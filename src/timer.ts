import type { Block, Mode } from './workout'

export type TickResult = { finished: boolean; changed: boolean }

/** Всё, что нужно, чтобы продолжить тренировку после перезапуска приложения. */
export type TimerState = { idx: number; endAt: number; paused: boolean; pausedRem: number }

/**
 * Часы тренировки без привязки к UI: время (Date.now(), мс) передаётся снаружи,
 * поэтому логику можно проверить в тестах. Если приложение спало дольше одного блока,
 * advance() перескакивает сразу на актуальный.
 *
 * Именно Date.now(), а не performance.now(): монотонные часы на iOS, по-видимому,
 * стоят, пока телефон спит, и время в снимке переживает перезапуск приложения.
 */
export class WorkoutTimer {
  readonly blocks: Block[]
  /** suffix[i] — суммарная длительность блоков начиная с i, в секундах. */
  readonly suffix: number[]
  idx = 0
  paused = false
  private endAt = 0
  private pausedRem = 0

  constructor(blocks: Block[]) {
    this.blocks = blocks
    this.suffix = new Array<number>(blocks.length + 1).fill(0)
    for (let i = blocks.length - 1; i >= 0; i--) this.suffix[i] = this.suffix[i + 1]! + blocks[i]!.d
  }

  static restore(blocks: Block[], s: TimerState): WorkoutTimer {
    const t = new WorkoutTimer(blocks)
    t.idx = s.idx
    t.endAt = s.endAt
    t.paused = s.paused
    t.pausedRem = s.pausedRem
    return t
  }

  snapshot(): TimerState {
    return { idx: this.idx, endAt: this.endAt, paused: this.paused, pausedRem: this.pausedRem }
  }

  /** Когда закончится вся тренировка, если не ставить на паузу. */
  get finishAt(): number {
    return this.endAt + this.suffix[this.idx + 1]! * 1000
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

  progress(now: number): number {
    return Math.min(1, Math.max(0, 1 - this.remaining(now) / this.duration))
  }

  start(now: number) {
    this.paused = false
    this.enter(0, now)
  }

  private enter(i: number, t0: number) {
    this.idx = i
    this.endAt = t0 + this.duration
  }

  advance(now: number): TickResult {
    if (this.paused || this.endAt > now) return { finished: false, changed: false }
    let t = this.endAt
    let i = this.idx + 1
    while (i < this.blocks.length && t + this.blocks[i]!.d * 1000 <= now) {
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
      this.paused = false
    } else {
      this.pausedRem = this.endAt - now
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

  /** «Назад»: первые 2 секунды блока — на предыдущий, дальше — к началу текущего. */
  back(now: number) {
    const elapsed = this.duration - this.remaining(now)
    this.jump(elapsed > 2000 || this.idx === 0 ? this.idx : this.idx - 1, now)
  }
}

/**
 * Время в итоге, с. У интервалов — вся тренировка по плану. У секундомера и таймера —
 * сколько шёл основной (последний) блок: его можно остановить раньше кнопкой.
 */
export function resultSeconds(timer: WorkoutTimer, mode: Mode, now: number): number {
  if (mode === 'intervals') return timer.total
  const last = timer.blocks.length - 1
  const d = timer.blocks[last]!.d
  // Время вышло само, в том числе пока приложение было закрыто: advance() не двигает idx.
  if (timer.idx < last) return d
  return Math.min(d, Math.floor(timer.elapsed(now) / 1000))
}
