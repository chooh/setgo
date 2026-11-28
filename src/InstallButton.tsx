import { useState } from 'react'
import { DownloadIcon, ShareIcon } from './icons'
import { promptInstall, useInstallKind } from './install'

export function InstallButton() {
  const kind = useInstallKind()
  const [help, setHelp] = useState(false)
  if (!kind) return null

  return (
    <>
      <button className="install" onClick={() => (kind === 'prompt' ? void promptInstall() : setHelp(true))}>
        <DownloadIcon />
        Установить
      </button>
      {help && (
        <div className="sheet-backdrop" onClick={() => setHelp(false)}>
          <div
            className="sheet"
            role="dialog"
            aria-modal="true"
            aria-labelledby="install-title"
            onClick={e => e.stopPropagation()}
          >
            <h3 id="install-title">Установка на iPhone</h3>
            <ol>
              <li>
                Нажмите «Поделиться» <ShareIcon /> в панели Safari
              </li>
              <li>Выберите «На экран „Домой“»</li>
              <li>Нажмите «Добавить»</li>
            </ol>
            <p>SetGo откроется без панелей браузера, будет работать офлайн и не даст экрану погаснуть.</p>
            <button className="ghost" onClick={() => setHelp(false)} autoFocus>
              Понятно
            </button>
          </div>
        </div>
      )}
    </>
  )
}
