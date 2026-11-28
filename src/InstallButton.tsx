import { useState } from 'react'
import { useT } from './i18n'
import { DownloadIcon, ShareIcon } from './icons'
import { promptInstall, useInstallKind } from './install'

export function InstallButton() {
  const t = useT()
  const kind = useInstallKind()
  const [help, setHelp] = useState(false)
  if (!kind) return null

  return (
    <>
      <div className="banner">
        <span>{t.installBanner}</span>
        <button className="install" onClick={() => (kind === 'prompt' ? void promptInstall() : setHelp(true))}>
          <DownloadIcon />
          {t.install}
        </button>
      </div>
      {help && (
        <div className="sheet-backdrop" onClick={() => setHelp(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
            onClick={e => e.stopPropagation()}
          >
            <h3 id="install-title">{t.installTitle}</h3>
            <ol>
              <li>
                {t.installShare[0]} <ShareIcon label={t.share} /> {t.installShare[1]}
              </li>
              <li>{t.installAdd}</li>
              <li>{t.installConfirm}</li>
            </ol>
            <p>{t.installNote}</p>
            <button className="ghost" onClick={() => setHelp(false)} autoFocus>
              {t.gotIt}
            </button>
          </div>
        </div>
      )}
    </>
  )
}
