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

describe('тренировка по тексту', () => {
  // подготовка 10 с, 10 повторений, отдых 01:00–01:30, 20 с работы
  const blocks = build({
    ...DEFAULTS,
    mode: 'workout',
    workout: 'prep: 00:10\n## A\n- 10 Squats\n  rest: 01:00-01:30\n- 00:20 Plank',
  })

  it('повторения ждут «вперёд», отдых диапазоном сам переходит на максимуме', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    t.advance(10_000)
    expect(t.current.ex?.name).toBe('Squats')
    expect(t.advance(10_000 + 30 * 60_000).changed).toBe(false)
    t.jump(2, 40_000)
    expect(t.untilSignal(40_000)).toBe(60_000)
    expect(t.untilSignal(99_000)).toBe(1_000)
    expect(t.untilSignal(100_000)).toBe(30_000)
    t.advance(130_000)
    expect(t.current.ex?.name).toBe('Plank')
  })

  it('повторения не кончаются сами и через 99:59, в том числе после сна приложения', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    // Приложение проспало подготовку и ещё три часа: стоим на повторениях с конца подготовки.
    expect(t.advance(3 * 3600_000)).toEqual({ finished: false, changed: true })
    expect(t.current.ex?.name).toBe('Squats')
    expect(t.elapsed(3 * 3600_000)).toBe(3 * 3600_000 - 10_000)
    expect(t.advance(5 * 3600_000).changed).toBe(false)
    // Когда закончится, неизвестно — и время тренировки не упирается в 99:59 повторений.
    expect(t.finishAt).toBe(Infinity)
    expect(resultSeconds(t, 'workout', 2 * 3600_000)).toBe(7200)
    t.jump(1, 0)
    const r = WorkoutTimer.restore(blocks, JSON.parse(JSON.stringify(t.snapshot())))
    expect(r.advance(10 * 3600_000).changed).toBe(false)
  })

  it('впереди повторения — время тренировки не ограничено планом', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    expect(t.finishAt).toBe(Infinity)
    t.jump(3, 0)
    expect(t.finishAt).toBe(20_000)
  })

  it('«назад» с блоком без времени рядом — всегда на предыдущий', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    // Отдых после повторений, прошла минута — всё равно к повторениям.
    t.jump(2, 0)
    t.back(60_000)
    expect(t.current.ex?.name).toBe('Squats')
    // На самих повторениях — к подготовке: начинать их заново незачем.
    t.back(90_000)
    expect(t.current.t).toBe('prep')
    // Обычные отсчёты — как раньше: позже 2 секунд — к началу текущего.
    t.jump(3, 0)
    t.back(5_000)
    expect(t.current.ex?.name).toBe('Plank')
  })

  it('итог — сколько шла на деле, без пауз', () => {
    const t = new WorkoutTimer(blocks)
    t.start(0)
    t.jump(1, 10_000)
    t.togglePause(20_000)
    t.togglePause(80_000)
    t.jump(2, 110_000)
    expect(resultSeconds(t, 'workout', 120_000)).toBe(60)
    // Закончилась сама, пока приложение было закрыто, — до своего конца.
    t.jump(3, 120_000)
    expect(t.advance(500_000).finished).toBe(true)
    expect(resultSeconds(t, 'workout', 500_000)).toBe(80)
  })

  it('пауза переживает снимок', () => {
    const t = new WorkoutTimer(blocks)
    t.start(1_000)
    t.togglePause(6_000)
    const r = WorkoutTimer.restore(blocks, JSON.parse(JSON.stringify(t.snapshot())))
    expect(resultSeconds(r, 'workout', 99_000)).toBe(5)
    r.togglePause(99_000)
    expect(resultSeconds(r, 'workout', 101_000)).toBe(7)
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
