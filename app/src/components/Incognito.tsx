import { useEffect, useState } from 'react'
import { NO_SETTINGS } from '../pictureSettings'
import type { HeldPictures } from '../useHeld'
import { useMaking, useStudioStatus } from '../useStudio'
import { IncognitoViewer } from './IncognitoViewer'
import { PictureForm } from './PictureForm'

/**
 * New pictures of which nothing is kept. The service writes nothing and holds them in its memory,
 * and what is typed here is in this screen only and goes when it is left.
 */
export function Incognito({ held }: { held: HeldPictures }) {
  const [installed, setInstalled] = useState(0)
  const status = useStudioStatus(installed)
  const [settings, setSettings] = useState(NO_SETTINGS)
  const making = useMaking(true)
  const { active, start } = making
  const { load } = held

  // What is held is read when this tab is opened and when a job ends, however it ends.
  useEffect(() => {
    if (!active) load()
  }, [active, load])

  return (
    <main className="create solo">
      <div className="create-form">
        <h2>Incognito: nothing is saved</h2>
        <p className="muted">
          Nothing is written to disk or to the library, and no record is kept of the description. A picture is held in
          memory until you save or discard it, and is gone when Pixipi closes.
        </p>
        <IncognitoViewer
          held={held.pictures}
          error={held.error}
          message={held.message}
          onSave={held.save}
          onLock={held.lock}
          onAdd={held.add}
          onDiscard={held.discard}
        />
        {status && (
          <PictureForm
            status={status}
            onInstalled={() => setInstalled((n) => n + 1)}
            settings={settings}
            onSettings={setSettings}
            making={making}
            onCreate={(request) => void start({ ...request, incognito: true })}
          />
        )}
      </div>
    </main>
  )
}
