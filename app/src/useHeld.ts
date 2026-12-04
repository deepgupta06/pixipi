import { useCallback, useEffect, useState } from 'react'
import { api } from './api'
import { base64ToBlob, fileToBase64, saveBlob, type SaveOptions, type SaveResult } from './saveFile'

/** A picture the service holds in memory for the user, not saved anywhere. */
export interface Held {
  job_id: number
  index: number
}

export type HeldPictures = ReturnType<typeof useHeld>

/** What came of putting a file where the user chose, outside Pixipi. */
type Saved = Exclude<SaveResult, 'needs-click'>

/** How a file of locked pictures is offered for saving. */
const lockedFile = (name: string): SaveOptions => ({
  name,
  description: 'Pixipi locked pictures',
  mime: 'application/octet-stream',
  ext: '.pxlock',
})

/** Once they are in a file, Pixipi has no reason to go on holding them. */
const letGo = (pictures: Held[]) =>
  Promise.all(pictures.map((p) => api.discardHeld(p.job_id, p.index).catch(() => undefined)))

/**
 * The incognito pictures, which only the service's memory holds until the user saves or discards
 * them, and the ways to do that.
 *
 * This lives in the app and not in the Incognito tab. A file can still be on its way when the user
 * goes to another tab, and the key that opens a locked one is shown only once.
 *
 * `open` is whether the Incognito tab is the one on the screen.
 */
export function useHeld(open: boolean) {
  const [pictures, setPictures] = useState<Held[]>([])
  const [error, setError] = useState<string | null>(null)
  // What last came of adding pictures to a locked file.
  const [message, setMessage] = useState<string | null>(null)
  // The key to a file of locked pictures, shown once and then gone.
  const [lockedKey, setLockedKey] = useState<{ key: string; count: number } | null>(null)
  // A file that has been made but not yet put anywhere, because the browser wants a fresh
  // click before it opens its save window.
  const [ready, setReady] = useState<{ blob: Blob; options: SaveOptions; done: (result: Saved) => void } | null>(null)

  const load = useCallback(() => {
    api.jobs().then(
      (jobs) => {
        // A job that is cancelled or fails lets go of what it made, a moment after it says so.
        const holding = jobs.filter((j) => j.incognito && j.state !== 'cancelled' && j.state !== 'error')
        setPictures(holding.flatMap((j) => j.held.map((h) => ({ job_id: j.id, index: h.index }))))
      },
      () => {},
    )
  }, [])

  // What is said about a save goes when the tab is left. What comes of one that was still under
  // way by then is said on the next visit.
  useEffect(() => {
    if (open) return
    const id = setTimeout(() => {
      setError(null)
      setMessage(null)
    }, 0)
    return () => clearTimeout(id)
  }, [open])

  const afterwards = (action: Promise<unknown>) => {
    setMessage(null)
    return action.then(
      () => {
        setError(null)
        load()
      },
      (e: unknown) => {
        setError(e instanceof Error ? e.message : 'That did not work')
        load()
      },
    )
  }

  // Let the user put a file somewhere. The browser opens its save window only for a click it
  // saw a moment ago, and making the file can take longer, so then another click is asked for.
  const putSomewhere = async (blob: Blob, options: SaveOptions): Promise<Saved> => {
    const first = await saveBlob(blob, options)
    if (first !== 'needs-click') return first
    return new Promise((resolve) =>
      setReady({
        blob,
        options,
        done: (result) => {
          setReady(null)
          resolve(result)
        },
      }),
    )
  }

  // Let the user put one picture wherever they like. It is let go only if the file is known to be written.
  const saveOne = async (picture: Held) => {
    const sent = await fetch(api.heldUrl(picture.job_id, picture.index), { cache: 'no-store' })
    if (!sent.ok) throw new Error('That picture is no longer held')
    // A neutral name: the description must not end up in a file name.
    const result = await putSomewhere(await sent.blob(), {
      name: 'picture.jpg',
      description: 'JPEG picture',
      mime: 'image/jpeg',
      ext: '.jpg',
    })
    if (result === 'written') await api.discardHeld(picture.job_id, picture.index)
  }

  // Encrypt pictures together under one key and let the user put the file where they like. Only
  // once it is written are the pictures let go, and the key is shown then and nowhere else.
  const lockTogether = async (chosen: Held[]) => {
    const { key, name, count, data } = await api.lockPictures(chosen)
    const result = await putSomewhere(base64ToBlob(data, 'application/octet-stream'), lockedFile(name))
    if (result === 'cancelled') return
    setLockedKey({ key, count })
    await letGo(chosen)
  }

  // Add pictures to a locked file the user already has, under that file's own key. The new file
  // is made first, and a wrong key or a damaged file is refused here, with a message for the
  // dialog, before anything changes. Only once the new file is written are the pictures let go.
  // The key serves that one request and is kept nowhere.
  const add = async (file: File, key: string, chosen: Held[]) => {
    const made = await api.addLocked(await fileToBase64(file), key, chosen)
    void afterwards(
      putSomewhere(base64ToBlob(made.data, 'application/octet-stream'), lockedFile(file.name)).then(async (result) => {
        if (result === 'cancelled') {
          setMessage('Nothing was changed. The pictures are still held.')
          return
        }
        await letGo(chosen)
        const added = made.added === 1 ? 'Added the picture' : `Added ${made.added} pictures`
        setMessage(
          result === 'written'
            ? `${added}. The file now holds ${made.total}, and the same key opens them all.`
            : `${added} in a new file, which your browser downloaded. The old file is unchanged. The new one holds ${made.total}, and the same key opens them all.`,
        )
      }),
    )
  }

  return {
    pictures,
    error,
    message,
    load,
    save: (picture: Held) => void afterwards(saveOne(picture)),
    lock: (chosen: Held[]) => void afterwards(lockTogether(chosen)),
    add,
    discard: (chosen: Held[]) =>
      void afterwards(Promise.all(chosen.map((p) => api.discardHeld(p.job_id, p.index)))),
    ready,
    lockedKey,
    forgetKey: () => setLockedKey(null),
  }
}
