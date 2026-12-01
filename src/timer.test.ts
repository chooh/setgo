import { describe, expect, it } from 'vitest'
import { WorkoutTimer, resultSeconds } from './timer'
import { DEFAULTS, OPEN, build } from './workout'

const blocks = build({ ...DEFAULTS, prep: 10, work: 20, rest: 10, rounds: 2, cycles: 1, cycleRest: 0 }) // prep, work, rest, work

describe('WorkoutTimer', () => {
  it('переходит между блоками и завершается', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    expect(t.totalRemaining(0)).toBe(60)
    expect(t.advance(9_999)).toEqual({ finished: false, changed: false })
    expect(t.advance(10_000)).toEqual({ finished: false, changed: true })
    expect(t.current.t).toBe('work')
    expect(t.remaining(15_000)).toBe(15_000)
    expect(t.advance(60_000).finished).toBe(true)
  })

  it('после долгого сна перескакивает сразу на актуальный блок', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    t.advance(45_000)
    expect(t.idx).toBe(3)
    expect(t.remaining(45_000)).toBe(15_000)
  })

  it('пауза замораживает время', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    t.togglePause(4_000)
    expect(t.advance(100_000).changed).toBe(false)
    expect(t.remaining(100_000)).toBe(6_000)
    t.togglePause(100_000)
    expect(t.remaining(103_000)).toBe(3_000)
  })

  it('«назад» в начале блока — на предыдущий, позже — к началу текущего', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    t.jump(1, 0)
    t.back(1_000)
    expect(t.idx).toBe(0)
    t.jump(1, 0)
    t.back(5_000)
    expect(t.idx).toBe(1)
    expect(t.remaining(5_000)).toBe(20_000)
  })

  it('«вперёд» с последнего блока сообщает о конце', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    expect(t.jump(4, 0)).toBe(false)
  })

  it('снимок восстанавливает таймер, в том числе на паузе', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    t.advance(12_000)
    const r = WorkoutTimer.restore(blocks, JSON.parse(JSON.stringify(t.snapshot())))
    expect(r.idx).toBe(1)
    expect(r.remaining(12_000)).toBe(18_000)
    expect(r.finishAt).toBe(60_000)

    t.togglePause(15_000)
    const p = WorkoutTimer.restore(blocks, t.snapshot())
    expect(p.paused).toBe(true)
    expect(p.remaining(999_999)).toBe(15_000)
  })
})

describe('resultSeconds', () => {
  it('интервалы — вся тренировка по плану', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    expect(resultSeconds(t, 'intervals', 5_000)).toBe(60)
  })

  it('секундомер — сколько прошло в основном блоке, без подготовки', () => {
    const t = new WorkoutTimer(build({ ...DEFAULTS, mode: 'up', prep: 10, cap: 0 }))
    t.start(0)
    t.advance(10_000)
    expect(t.current.d).toBe(OPEN)
    expect(resultSeconds(t, 'up', 10_000 + 83_400)).toBe(83)
  })

  it('время вышло само — весь основной блок', () => {
    const t = new WorkoutTimer(build({ ...DEFAULTS, mode: 'down', prep: 10, countdown: 30 }))
    t.start(0)
    expect(t.advance(100_000).finished).toBe(true)
    expect(resultSeconds(t, 'down', 100_000)).toBe(30)
  })
})
