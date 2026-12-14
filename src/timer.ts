import type { Block, Mode } from './workout'

export type TickResult = { finished: boolean; changed: boolean }

/**
 * Всё, что нужно, чтобы продолжить тренировку после перезапуска приложения.
 * startAt и pausedAt — для фактического времени тренировки (в снимках старых версий их нет).
 */
export type TimerState = {
  idx: number
  endAt: number
  paused: boolean
  pausedRem: number
  startAt?: number
  pausedAt?: number
}

/**
 * Часы тренировки без привязки к UI: время (Date.now(), мс) передаётся снаружи,
 * поэтому логику можно проверить в тестах. Если приложение спало дольше одного блока,
 * advance() перескакивает сразу на актуальный, но не дальше блока, который ждёт кнопки
 * (open): с него — только по кнопке, сколько бы ни прошло.
 *
 * Именно Date.now(), а не performance.now(): монотонные часы на iOS, по-видимому,
 * стоят, пока телефон спит, и время в снимке переживает перезапуск приложения.
 */
export class WorkoutTimer {
  readonly blocks: Block[]
  /**
   * suffix[i] — суммарная длительность блоков начиная с i, в секундах. Если среди них есть
   * блок без конца (open) — Infinity: когда закончится тренировка, неизвестно.
   */
  readonly suffix: number[]
  idx = 0
  paused = false
  private endAt = 0
  private pausedRem = 0
  /** Начало тренировки, сдвинутое вперёд на все паузы. */
  private startAt = 0
  private pausedAt = 0

  constructor(blocks: Block[]) {
    this.blocks = blocks
    this.suffix = new Array<number>(blocks.length + 1).fill(0)
    for (let i = blocks.length - 1; i >= 0; i--) this.suffix[i] = this.suffix[i + 1]! + (blocks[i]!.open ? Infinity : blocks[i]!.d)
  }

  static restore(blocks: Block[], s: TimerState): WorkoutTimer {
    const t = new WorkoutTimer(blocks)
    t.idx = s.idx
    t.endAt = s.endAt
    t.paused = s.paused
    t.pausedRem = s.pausedRem
    t.startAt = s.startAt ?? 0
    t.pausedAt = s.pausedAt ?? 0
    return t
  }

  snapshot(): TimerState {
    const { idx, endAt, paused, pausedRem, startAt, pausedAt } = this
    return { idx, endAt, paused, pausedRem, startAt, pausedAt }
  }

  /** Когда закончится вся тренировка, если не ставить на паузу; Infinity — неизвестно (open). */
  get finishAt(): number {
    return this.current.open ? Infinity : this.endAt + this.suffix[this.idx + 1]! * 1000
  }

  get current(): Block {
    return this.blocks[this.idx]!
  }

  get duration(): number {
    return this.current.d * 1000
  }

  get total(): number {
    return this.suffix[0]!
  }

  /** Остаток текущего блока, мс. */
  remaining(now: number): number {
    return this.paused ? this.pausedRem : this.endAt - now
  }

  /** Сколько прошло в текущем блоке, мс. */
  elapsed(now: number): number {
    return this.duration - this.remaining(now)
  }

  /** Остаток всей тренировки, с (округлён вверх по текущему блоку). */
  totalRemaining(now: number): number {
    return Math.ceil(this.remaining(now) / 1000) + this.suffix[this.idx + 1]!
  }

  /**
   * До ближайшего сигнала, мс: у отдыха диапазоном — сначала до «можно идти» (min),
   * потом до конца. У остальных — до конца блока.
   */
  untilSignal(now: number): number {
    const rem = this.remaining(now)
    const { d, min } = this.current
    const afterMin = min === undefined ? 0 : (d - min) * 1000
    return rem > afterMin ? rem - afterMin : rem
  }

  progress(now: number): number {
    return Math.min(1, Math.max(0, 1 - this.remaining(now) / this.duration))
  }

  /** Сколько тренировка идёт без пауз, мс. Закончилась сама — до её конца. */
  spent(now: number): number {
    return (this.paused ? this.pausedAt : Math.min(now, this.finishAt)) - this.startAt
  }

  start(now: number) {
    this.paused = false
    this.startAt = now
    this.enter(0, now)
  }

  private enter(i: number, t0: number) {
    this.idx = i
    this.endAt = t0 + this.duration
  }

  advance(now: number): TickResult {
    if (this.paused || this.current.open || this.endAt > now) return { finished: false, changed: false }
    let t = this.endAt
    let i = this.idx + 1
    while (i < this.blocks.length && !this.blocks[i]!.open && t + this.blocks[i]!.d * 1000 <= now) {
      t += this.blocks[i]!.d * 1000
      i++
    }
    if (i >= this.blocks.length) return { finished: true, changed: false }
    this.enter(i, t)
    return { finished: false, changed: true }
  }

  togglePause(now: number) {
    if (this.paused) {
      this.endAt = now + this.pausedRem
      this.startAt += now - this.pausedAt
      this.paused = false
    } else {
      this.pausedRem = this.endAt - now
      this.pausedAt = now
      this.paused = true
    }
  }

  /** Переход на блок i; возвращает false, если блоков больше нет. */
  jump(i: number, now: number): boolean {
    if (i >= this.blocks.length) return false
    this.enter(Math.max(0, i), now)
    if (this.paused) this.pausedRem = this.duration
    return true
  }

  /**
   * «Назад»: первые 2 секунды блока — на предыдущий, дальше — к началу текущего.
   * Но если предыдущий или текущий блок ждёт кнопки (open) — всегда на предыдущий:
   * так случайное «Готово» легко отменить, а начинать заново блок без времени незачем.
   */
  back(now: number) {
    const i = this.idx
    const toPrev = i > 0 && (this.elapsed(now) <= 2000 || this.current.open || this.blocks[i - 1]!.open)
    this.jump(toPrev ? i - 1 : i, now)
  }
}

/**
 * Время в итоге, с. У интервалов — вся тренировка по плану. У секундомера и таймера —
 * сколько шёл основной (последний) блок: его можно остановить раньше кнопкой.
 * У тренировки по тексту плана нет (повторения идут сколько идут) — сколько шла на деле, без пауз.
 */
export function resultSeconds(timer: WorkoutTimer, mode: Mode, now: number): number {
  if (mode === 'intervals') return timer.total
  if (mode === 'workout') return Math.floor(timer.spent(now) / 1000)
  const last = timer.blocks.length - 1
  const d = timer.blocks[last]!.d
  // Время вышло само, в том числе пока приложение было закрыто: advance() не двигает idx.
  if (timer.idx < last) return d
  return Math.min(d, Math.floor(timer.elapsed(now) / 1000))
}
