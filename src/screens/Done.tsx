import { fmt, type Settings } from '../workout'

type Props = { settings: Settings; total: number; onAgain: () => void; onBack: () => void }

export function Done({ settings, total, onAgain, onBack }: Props) {
  return (
    <section className="screen" id="done" aria-label="Тренировка завершена">
      <h2>Готово!</h2>
      <p>Отличная работа, тренировка завершена.</p>
      <div className="donestats">
        <div>
          <strong>{fmt(total)}</strong>
          <span>время</span>
        </div>
        <div>
          <strong>{settings.rounds * settings.cycles}</strong>
          <span>раундов</span>
        </div>
        <div>
          <strong>{settings.cycles}</strong>
          <span>циклов</span>
        </div>
      </div>
      <div className="btns">
        <button className="start" onClick={onAgain}>
          Ещё раз
        </button>
        <button className="ghost" onClick={onBack}>
          К настройкам
        </button>
      </div>
    </section>
  )
}
