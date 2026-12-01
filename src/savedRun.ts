import { WorkoutTimer, resultSeconds, type TimerState } from './timer'
import { build, normalizeSettings, type Settings } from './workout'

/**
 * iOS выгружает установленное приложение, пока экран заблокирован, и при разблокировке
 * открывает его заново. Чтобы тренировка не сбрасывалась, её состояние лежит в localStorage.
 */
const KEY = 'setgo-run'

/** Тренировка, закончившаяся, пока приложение было закрыто, показывается итогом столько времени. */
const SHOW_DONE_FOR = 30 * 60_000
/** Тренировка на паузе забывается через столько времени. */
const KEEP_PAUSED_FOR = 6 * 60 * 60_000

type Saved = { settings: Settings; timer: TimerState; savedAt: number }

export type Restored =
  | { name: 'run'; settings: Settings; timer: WorkoutTimer }
  | { name: 'done'; settings: Settings; total: number }

export function saveRun(settings: Settings, timer: WorkoutTimer) {
  try {
    const saved: Saved = { settings, timer: timer.snapshot(), savedAt: Date.now() }
    localStorage.setItem(KEY, JSON.stringify(saved))
  } catch {
    /* хранилище недоступно */
  }
}

export function clearRun() {
  try {
    localStorage.removeItem(KEY)
  } catch {
    /* хранилище недоступно */
  }
}

export function loadRun(now: number): Restored | null {
  let saved: Saved
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return null
    saved = JSON.parse(raw) as Saved
  } catch {
    return null
  }
  const settings = normalizeSettings(saved.settings)
  // Режим неизвестен (запись более новой версии, испорченная) — блоки построились бы другие,
  // и снимок таймера к ним не подходит. Запись без режима — старая версия, это интервалы.
  if (saved.settings.mode !== undefined && saved.settings.mode !== settings.mode) {
    clearRun()
    return null
  }
  const blocks = build(settings)
  const s = saved.timer
  if (!blocks.length || !(s?.idx >= 0 && s.idx < blocks.length) || !Number.isFinite(s.endAt)) {
    clearRun()
    return null
  }
  const timer = WorkoutTimer.restore(blocks, s)
  if (timer.paused) {
    if (now - saved.savedAt <= KEEP_PAUSED_FOR) return { name: 'run', settings, timer }
  } else {
    const finishAt = timer.finishAt
    if (!timer.advance(now).finished) return { name: 'run', settings, timer }
    if (now - finishAt <= SHOW_DONE_FOR) {
      clearRun()
      return { name: 'done', settings, total: resultSeconds(timer, settings.mode, now) }
    }
  }
  clearRun()
  return null
}
