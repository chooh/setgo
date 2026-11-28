import { describe, expect, it } from 'vitest'
import { WorkoutTimer } from './timer'
import { build } from './workout'

const blocks = build({ prep: 10, work: 20, rest: 10, rounds: 2, cycles: 1, cycleRest: 0 }) // prep, work, rest, work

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
})
