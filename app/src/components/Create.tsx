import { useCallback, useEffect, useState } from 'react'
import { api, type Creation, type PhotoSummary } from '../api'
import { NO_SETTINGS, settingsOf } from '../pictureSettings'
import { useMaking, useStudioStatus } from '../useStudio'
import { PictureForm } from './PictureForm'
import { Results } from './StudioParts'

interface Props {
  onOpen: (photo: PhotoSummary) => void
  /** The library gained pictures. */
  onChange: () => void
  /** Settings of an earlier picture to start from. */
  reuse: Creation | null
  /** Changes when a created picture is deleted, so the list here is read again. */
  revision: number
}

/** New pictures, saved to the library as they are made. */
export function Create({ onOpen, onChange, reuse, revision }: Props) {
  const [installed, setInstalled] = useState(0)
  const status = useStudioStatus(installed)
  const [settings, setSettings] = useState(NO_SETTINGS)
  const [history, setHistory] = useState<Creation[]>([])

  const loadHistory = useCallback(() => {
    api.history('generated').then(setHistory, () => {})
  }, [])
  const making = useMaking(false, () => {
    onChange()
    loadHistory()
  })
  const { job, start } = making

  useEffect(() => {
    const id = setTimeout(loadHistory, 0)
    return () => clearTimeout(id)
  }, [loadHistory, revision])

  useEffect(() => {
    if (!reuse) return
    const id = setTimeout(() => setSettings(settingsOf(reuse)), 0)
    return () => clearTimeout(id)
  }, [reuse])

  if (!status) return <main className="create" />

  return (
    <main className="create">
      <div className="create-form">
        <PictureForm
          status={status}
          onInstalled={() => setInstalled((n) => n + 1)}
          settings={settings}
          onSettings={setSettings}
          making={making}
          onCreate={(request) => void start(request)}
        />
        {job?.state === 'done' && (
          <section>
            <h3>Saved to your library</h3>
            <Results photos={job.results} onOpen={onOpen} />
          </section>
        )}
        <p className="muted">New pictures are saved in {status.creations_dir}</p>
      </div>

      <div className="create-history">
        <h3>Earlier pictures</h3>
        {history.length === 0 && <p className="muted">Pictures you create appear here with the settings used.</p>}
        {history.map((c) => (
          <div key={c.photo.id} className="history-item">
            <button className="tile" onClick={() => onOpen(c.photo)} aria-label="Open picture">
              <img src={api.thumbUrl(c.photo.hash, 256)} alt="" />
            </button>
            <div>
              <div className="history-prompt">{c.params.prompt}</div>
              <div className="muted">
                {[
                  c.params.person_name,
                  status.styles.find((s) => s.id === c.params.style)?.label,
                  status.sizes.find((s) => s.id === c.params.size)?.label,
                  `seed ${c.params.seed}`,
                  c.params.steps !== undefined && `${c.params.steps} steps`,
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </div>
              <button className="link" onClick={() => setSettings(settingsOf(c))}>
                Use these settings
              </button>
            </div>
          </div>
        ))}
      </div>
    </main>
  )
}
