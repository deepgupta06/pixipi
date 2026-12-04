import { useEffect, useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import { api, type PersonCandidate, type PromptMention, type StudioJobRequest, type StudioStatus } from '../api'
import type { PictureSettings, Who } from '../pictureSettings'
import type { useJob } from '../useStudio'
import { JobProgress, ModelsNeeded, Steps } from './StudioParts'

interface Props {
  status: StudioStatus
  /** Models were installed, so the status is out of date. */
  onInstalled: () => void
  settings: PictureSettings
  onSettings: Dispatch<SetStateAction<PictureSettings>>
  /** The job of the screen this form is on. */
  making: ReturnType<typeof useJob>
  onCreate: (request: StudioJobRequest) => void
}

function Face({ person, selected, onPick }: { person: PersonCandidate; selected: boolean; onPick: () => void }) {
  return (
    <button className="who" aria-pressed={selected} onClick={onPick}>
      {person.cover_face_id !== null && <img src={api.faceUrl(person.cover_face_id)} alt="" />}
      <span>
        {person.name}
        <span className="muted"> · {person.photo_count.toLocaleString()} photos</span>
      </span>
    </button>
  )
}

/**
 * What a new picture should be, and the button that makes it. The Create and Incognito tabs both
 * show this form, each with its own settings and its own job, and decide what becomes of the result.
 *
 * Its text boxes have `autoComplete` off, because a browser may write what is typed in a page to disk,
 * to bring its tabs back after a crash, and the words for an incognito picture must not end up there.
 */
export function PictureForm({ status, onInstalled, settings, onSettings, making, onCreate }: Props) {
  const { prompt, avoid, size, style, count, seed, steps, expand, detail, lighting, who, build } = settings
  const set = (change: Partial<PictureSettings>) => onSettings((s) => ({ ...s, ...change }))
  const { job, active, error, cancel } = making
  const [mentions, setMentions] = useState<PromptMention[]>([])

  // Look for people's names a moment after typing stops.
  useEffect(() => {
    let current = true
    const id = setTimeout(() => {
      if (!prompt.trim()) return setMentions([])
      api.promptPeople(prompt).then(
        (r) => current && setMentions(r.mentions),
        () => {},
      )
    }, 350)
    return () => {
      current = false
      clearTimeout(id)
    }
  }, [prompt])

  const named = mentions.filter((m) => m.status !== 'unknown')
  const unknown = mentions.filter((m) => m.status === 'unknown')
  const candidates = useMemo(() => {
    const seen = new Map<number, PersonCandidate>()
    for (const m of named) for (const c of m.candidates) seen.set(c.person_id, c)
    return [...seen.values()]
  }, [named])
  // One clear name needs no question; anything else waits for the user's choice.
  const obvious = named.length === 1 && named[0].status === 'match' ? named[0].candidates[0].person_id : null
  const chosen: Who =
    who === 'nobody' ? 'nobody' : who !== null && candidates.some((c) => c.person_id === who) ? who : obvious
  const undecided = named.length > 0 && chosen === null
  const personId = typeof chosen === 'number' ? chosen : undefined
  const person = candidates.find((c) => c.person_id === personId)

  const styleModel = style ? [`lora-${style}`] : []
  const needed = [
    ...status.features[personId !== undefined ? 'generate_person' : 'generate'],
    ...styleModel.filter((m) => status.models.some((x) => x.id === m && !x.installed)),
  ]

  const has = (id: string) => status.models.some((m) => m.id === id && m.installed)
  const helpersMissing = status.helpers.filter((id) => !has(id))

  const generate = () =>
    onCreate({
      operation: 'generate',
      prompt,
      negative_prompt: avoid,
      size,
      style: style || undefined,
      count,
      steps: steps ?? undefined,
      expand,
      detail,
      lighting,
      seed: seed.trim() ? Number(seed) : undefined,
      person_id: personId,
      build: personId !== undefined && build ? build : undefined,
    })

  return (
    <>
      <h2>Create a picture</h2>
      <label className="field">
        <span>Describe it. You can name someone from your People.</span>
        <textarea
          rows={3}
          value={prompt}
          placeholder="Amit playing guitar on stage"
          autoComplete="off"
          onChange={(e) => set({ prompt: e.target.value })}
        />
      </label>

      {named.length > 0 && (
        <section className="who-box">
          {named.length === 1 && named[0].status === 'match' ? (
            <h3>This will look like</h3>
          ) : named.length === 1 ? (
            <h3>Which “{named[0].text}” do you mean?</h3>
          ) : (
            <h3>A picture can show one person you know for now. Who should it be?</h3>
          )}
          <div className="who-list">
            {candidates.map((c) => (
              <Face
                key={c.person_id}
                person={c}
                selected={chosen === c.person_id}
                onPick={() => set({ who: c.person_id })}
              />
            ))}
            <button className="who" aria-pressed={chosen === 'nobody'} onClick={() => set({ who: 'nobody' })}>
              <span>Nobody I know: just use the words</span>
            </button>
          </div>
          {person && (
            <p className="muted">
              Pixipi studies a few of the clearest photos of {person.name} on this computer. Nothing is sent
              anywhere.
            </p>
          )}
          {person && (
            <div className="field">
              <span>Body (optional)</span>
              <div className="chips">
                <button aria-pressed={build === ''} onClick={() => set({ build: '' })}>
                  Not specified
                </button>
                {status.builds.map((b) => (
                  <button key={b.id} aria-pressed={build === b.id} onClick={() => set({ build: b.id })}>
                    {b.label}
                  </button>
                ))}
              </div>
              <p className="muted">
                A face does not show the body, so Pixipi draws one from the words. Choose a build if it should
                match {person.name}.
              </p>
            </div>
          )}
        </section>
      )}
      {unknown.length > 0 && (
        <p className="muted">
          Nobody in your People is called {unknown.map((m) => `“${m.text}”`).join(' or ')}, so the picture will not
          look like anyone you know. Name them in People first if it should.
        </p>
      )}

      <div className="field">
        <span>Shape</span>
        <div className="chips">
          {status.sizes.map((s) => (
            <button key={s.id} aria-pressed={size === s.id} onClick={() => set({ size: s.id })}>
              {s.label}
              <span className="muted">
                {' '}
                {s.width}×{s.height}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="field">
        <span>Look</span>
        <div className="chips">
          <button aria-pressed={style === ''} onClick={() => set({ style: '' })}>
            None
          </button>
          {status.styles.map((s) => (
            <button key={s.id} aria-pressed={style === s.id} onClick={() => set({ style: s.id })}>
              {s.label}
            </button>
          ))}
        </div>
      </div>
      <label className="field">
        <span>Things to avoid (optional)</span>
        <input
          value={avoid}
          placeholder="rain, crowds"
          autoComplete="off"
          onChange={(e) => set({ avoid: e.target.value })}
        />
      </label>
      <div className="row">
        <label className="field">
          <span>Versions</span>
          <select value={count} onChange={(e) => set({ count: Number(e.target.value) })}>
            {Array.from({ length: status.max_count }, (_, i) => i + 1).map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span>Seed (empty for a new picture each time)</span>
          <input
            inputMode="numeric"
            value={seed}
            placeholder="random"
            autoComplete="off"
            onChange={(e) => set({ seed: e.target.value.replace(/\D/g, '').slice(0, 9) })}
          />
        </label>
      </div>
      <Steps status={status} value={steps} onChange={(n) => set({ steps: n })} />
      <div className="field">
        <span>Quality helpers</span>
        <label className="check">
          <input
            type="checkbox"
            checked={expand && has('prompt-expansion')}
            disabled={!has('prompt-expansion')}
            onChange={(e) => set({ expand: e.target.checked })}
          />
          Add detail to my description for me
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={lighting && has('lora-lighting')}
            disabled={!has('lora-lighting')}
            onChange={(e) => set({ lighting: e.target.checked })}
          />
          Cinematic lighting
        </label>
        <label className="field">
          <span>Fine detail</span>
          <select
            value={has('lora-detail') ? detail : 0}
            disabled={!has('lora-detail')}
            onChange={(e) => set({ detail: Number(e.target.value) })}
          >
            <option value={0}>Off</option>
            <option value={1}>Normal</option>
            <option value={2}>Strong</option>
          </select>
        </label>
        {helpersMissing.length > 0 && (
          <ModelsNeeded status={status} needed={helpersMissing} optional onInstalled={onInstalled} />
        )}
      </div>

      {needed.length > 0 ? (
        <ModelsNeeded status={status} needed={needed} onInstalled={onInstalled} />
      ) : job && active ? (
        <JobProgress job={job} onCancel={cancel} />
      ) : (
        <button className="primary" disabled={!prompt.trim() || undecided} onClick={generate}>
          Create
        </button>
      )}
      {undecided && <p className="muted">Choose who the picture should show first.</p>}
      {job?.state === 'cancelled' && <p className="muted">Cancelled. Nothing was saved.</p>}
      {error && <p className="form-error">{error}</p>}
    </>
  )
}
