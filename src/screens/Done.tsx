import { useT } from '../i18n'
import { fmt, type Settings } from '../workout'

type Props = { settings: Settings; total: number; onAgain: () => void; onBack: () => void }

export function Done({ settings, total, onAgain, onBack }: Props) {
  const t = useT()
  return (
    <section className="screen" id="done" aria-label={t.doneScreen}>
      <h2>{t.done}</h2>
      <p>{t.doneText}</p>
      <div className="donestats">
        <div>
          <strong>{fmt(total)}</strong>
          <span>{t.time}</span>
        </div>
        {settings.mode === 'intervals' && (
          <>
            <div>
              <strong>{settings.rounds * settings.cycles}</strong>
              <span>{t.rounds}</span>
            </div>
            <div>
              <strong>{settings.cycles}</strong>
              <span>{t.cycles}</span>
            </div>
          </>
        )}
      </div>
      <div className="btns">
        <button className="start" onClick={onAgain}>
          {t.again}
        </button>
        <button className="ghost" onClick={onBack}>
          {t.back}
        </button>
      </div>
    </section>
  )
}
