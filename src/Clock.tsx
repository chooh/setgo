import { fmt } from './workout'

/**
 * Время «ММ:СС», где каждый символ — в ячейке фиксированной ширины.
 * В Oswald нет табличных цифр (OpenType tnum), и «1» на треть уже «0»:
 * без ячеек отсчёт меняет ширину каждую секунду и двоеточие прыгает.
 *
 * short — только секунды двумя цифрами («40», «09»): отсчёт последней минуты на табло.
 */
export function Clock({ seconds, short = false }: { seconds: number; short?: boolean }) {
  const text = short ? String(Math.max(0, Math.round(seconds))).padStart(2, '0') : fmt(seconds)
  return (
    <span className="clock">
      {[...text].map((ch, i) => (
        <span key={i} className={ch === ':' ? 'sep' : 'dig'}>
          {ch}
        </span>
      ))}
    </span>
  )
}
