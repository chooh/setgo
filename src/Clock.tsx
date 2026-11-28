import { fmt } from './workout'

/**
 * Время «ММ:СС», где каждый символ — в ячейке фиксированной ширины.
 * В Oswald нет табличных цифр (OpenType tnum), и «1» на треть уже «0»:
 * без ячеек отсчёт меняет ширину каждую секунду и двоеточие прыгает.
 */
export function Clock({ seconds }: { seconds: number }) {
  return (
    <span className="clock">
      {[...fmt(seconds)].map((ch, i) => (
        <span key={i} className={ch === ':' ? 'sep' : 'dig'}>
          {ch}
        </span>
      ))}
    </span>
  )
}
