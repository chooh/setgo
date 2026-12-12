// @vitest-environment jsdom
import { beforeEach, expect, it } from 'vitest'
import { loadRun, saveRun } from './savedRun'
import { WorkoutTimer } from './timer'
import { DEFAULTS, build, type Settings } from './workout'

const settings: Settings = { ...DEFAULTS, prep: 10, work: 20, rest: 10, rounds: 2, cycles: 1, cycleRest: 0 } // 60 с
const started = (at: number) => {
  const t = new WorkoutTimer(build(settings))
  t.start(at)
  return t
}

beforeEach(() => localStorage.clear())

it('без сохранённой тренировки — ничего', () => {
  expect(loadRun(0)).toBeNull()
})

it('идущая тренировка продолжается по реальному времени', () => {
  saveRun(settings, started(1_000_000))
  const r = loadRun(1_000_000 + 45_000)
  expect(r?.name).toBe('run')
  if (r?.name === 'run') expect(r.timer.idx).toBe(3)
})

it('закончившаяся недавно — итог, давно — настройки', () => {
  saveRun(settings, started(0))
  expect(loadRun(60_000 + 60_000)).toMatchObject({ name: 'done', total: 60 })
  expect(localStorage.getItem('setgo-run')).toBeNull()

  saveRun(settings, started(0))
  expect(loadRun(60_000 + 31 * 60_000)).toBeNull()
})

it('запись старой версии, без режима, — интервалы', () => {
  const t = started(0)
  const { mode: _, cap: __, countdown: ___, ...old } = settings
  localStorage.setItem('setgo-run', JSON.stringify({ settings: old, timer: t.snapshot(), savedAt: 0 }))
  expect(loadRun(15_000)).toMatchObject({ name: 'run', settings: { mode: 'intervals' } })
})

it('неизвестный режим в записи — тренировка забывается: снимок таймера от других блоков', () => {
  const t = started(0)
  localStorage.setItem('setgo-run', JSON.stringify({ settings: { ...settings, mode: 'whatever' }, timer: t.snapshot(), savedAt: 0 }))
  expect(loadRun(15_000)).toBeNull()
  expect(localStorage.getItem('setgo-run')).toBeNull()
})

it('тренировка по тексту продолжается после перезапуска', () => {
  const s: Settings = { ...DEFAULTS, mode: 'workout', workout: 'prep: 00:10\n## A x2\n- 15 Squats\n  rest: 00:30' }
  const t = new WorkoutTimer(build(s))
  t.start(0)
  saveRun(s, t)
  const r = loadRun(5 * 60_000)
  expect(r).toMatchObject({ name: 'run', settings: { mode: 'workout' } })
  if (r?.name === 'run') expect(r.timer.current.ex?.name).toBe('Squats')
})

it('испорченная запись игнорируется', () => {
  localStorage.setItem('setgo-run', '{"settings":{"rounds":2},"timer":{"idx":99}}')
  expect(loadRun(0)).toBeNull()
  localStorage.setItem('setgo-run', 'not json')
  expect(loadRun(0)).toBeNull()
})
