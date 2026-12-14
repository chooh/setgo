import { describe, expect, it } from 'vitest'
import { parseTime, parseWorkout, type ParseErrorCode, type Workout } from './workoutFormat'

// Примеры из workout-format.md.
const EXAMPLE_1 = `# Workout 1

## A x3 — For quality
- 00:20/side Split Squat Iso Hold
- 00:20 Plank
- 20 Scap Push-up
- 00:20 Plank
- 15 V-ups
  rest: free
  Rest as long as you need to do the planks and V-ups unbroken.

## B x3
- 20 alt Low Switch Landmine Cossack Squat
  tempo: 2-0-2-0
  No barbell. 1 side = 1 rep.
- 00:30/side Single Arm Plank
  rest: 02:00

## C x3
- 10 alt Archer Push-up
  tempo: 2-0-X-0
  10 total, alternating sides.
- 20 Air Squats Knee Banded
  tempo: 2-0-2-0
- 10 In-Out Squat Jump
  rest: 02:00-02:30
`

const EXAMPLE_2 = `# Workout 2

## A x3
- 00:50 Deadbug
- 15/side Side Plank Raise
- 00:50 Wall Sit Heel Raise
  rest: 01:30-02:00

## B x3
- 20 alt Kneel to Squat
  Legs alternate, 20 total.
- 15/side Side Plank Powell Raise
  weight: 3 kg
  rest: 02:00

## C x1 — AMRAP 2 min
- 02:00 Caterpillar + Push-up Ladder
  rest: 01:00
  Caterpillar + 1 push-up, then caterpillar + 2, then + 3,
  and keep adding 1 until 02:00 is up.
`

const ok = (text: string): Workout => {
  const r = parseWorkout(text)
  if (!r.ok) throw new Error(JSON.stringify(r.errors))
  return r.workout
}

const errors = (text: string) => {
  const r = parseWorkout(text)
  return r.ok ? [] : r.errors.map(e => [e.line, e.code] as [number, ParseErrorCode])
}

describe('parseTime', () => {
  it('только мм:сс', () => {
    expect(parseTime('00:20')).toBe(20)
    expect(parseTime('01:30')).toBe(90)
    for (const s of ['1:30', '0:20', ':20', '20s', '90', '00:60', '001:00']) expect(parseTime(s)).toBeNull()
  })
})

describe('parseWorkout', () => {
  it('пример 1', () => {
    const w = ok(EXAMPLE_1)
    expect(w.title).toBe('Workout 1')
    expect(w.sections.map(s => [s.id, s.rounds, s.title, s.exercises.length])).toEqual([
      ['A', 3, 'For quality', 5],
      ['B', 3, undefined, 2],
      ['C', 3, undefined, 3],
    ])
    const [a, b, c] = w.sections
    expect(a!.exercises[0]).toEqual({
      name: 'Split Squat Iso Hold',
      volume: { sec: 20 },
      sides: 'each',
      limb: 'side',
      rest: { t: 'none' },
    })
    expect(a!.exercises[2]).toMatchObject({ name: 'Scap Push-up', volume: { reps: 20 }, sides: 'none' })
    expect(a!.exercises[4]).toMatchObject({
      rest: { t: 'free' },
      notes: 'Rest as long as you need to do the planks and V-ups unbroken.',
    })
    expect(b!.exercises[0]).toEqual({
      name: 'Low Switch Landmine Cossack Squat',
      volume: { reps: 20 },
      sides: 'alt',
      rest: { t: 'none' },
      tempo: '2-0-2-0',
      notes: 'No barbell. 1 side = 1 rep.',
    })
    expect(b!.exercises[1]).toMatchObject({ volume: { sec: 30 }, sides: 'each', rest: { t: 'fixed', sec: 120 } })
    expect(c!.exercises[0]!.tempo).toBe('2-0-X-0')
    expect(c!.exercises[2]!.rest).toEqual({ t: 'range', min: 120, max: 150 })
  })

  it('пример 2: вес, многострочная заметка, блок из одного раунда', () => {
    const w = ok(EXAMPLE_2)
    const [a, b, c] = w.sections
    expect(a!.exercises[1]).toMatchObject({ name: 'Side Plank Raise', volume: { reps: 15 }, sides: 'each' })
    expect(a!.exercises[2]!.rest).toEqual({ t: 'range', min: 90, max: 120 })
    expect(b!.exercises[1]).toMatchObject({ weight: '3 kg', rest: { t: 'fixed', sec: 120 } })
    expect(c).toMatchObject({ id: 'C', rounds: 1, title: 'AMRAP 2 min' })
    expect(c!.exercises[0]).toMatchObject({
      name: 'Caterpillar + Push-up Ladder',
      volume: { sec: 120 },
      rest: { t: 'fixed', sec: 60 },
      notes: 'Caterpillar + 1 push-up, then caterpillar + 2, then + 3,\nand keep adding 1 until 02:00 is up.',
    })
  })

  it('без числа раундов — один раунд; дефис вместо тире; без названия тренировки', () => {
    const w = ok('## A - Warm-up\n- 10 Squats\n## b x2\n- 00:30 Plank')
    expect(w.title).toBeUndefined()
    expect(w.sections.map(s => [s.id, s.rounds, s.title])).toEqual([
      ['A', 1, 'Warm-up'],
      ['B', 2, undefined],
    ])
  })

  it('значения отдыха', () => {
    const rest = (v: string) => ok(`## A\n- 10 Squats\n  rest: ${v}`).sections[0]!.exercises[0]!.rest
    expect(rest('00:00')).toEqual({ t: 'none' })
    expect(rest('02:00')).toEqual({ t: 'fixed', sec: 120 })
    expect(rest('01:30-02:00')).toEqual({ t: 'range', min: 90, max: 120 })
    expect(rest('01:30 - 02:00')).toEqual({ t: 'range', min: 90, max: 120 })
    expect(rest('01:00-01:00')).toEqual({ t: 'fixed', sec: 60 })
    expect(rest('Free')).toEqual({ t: 'free' })
  })

  it('свойства без учёта регистра ключа, прочие строки — заметка, CHECK: тоже', () => {
    const e = ok('## A\n- 10 Squats\n  Weight: bodyweight\n  Video: https://example.com/v\n  CHECK: per side or total?')
      .sections[0]!.exercises[0]!
    expect(e).toMatchObject({ weight: 'bodyweight', video: 'https://example.com/v', notes: 'CHECK: per side or total?' })
  })

  it('свойства и заметки вложенным списком, ключи жирным, темп с пробелами', () => {
    const e = ok(`## A
- 15 Push Ups
  - **rest:** 00:30
  - **weight:** 35kg
  - tempo: 0 - X - 4 - 0
  - Rest as long as you need to do push ups.`).sections[0]!.exercises[0]!
    expect(e).toEqual({
      name: 'Push Ups',
      volume: { reps: 15 },
      sides: 'none',
      rest: { t: 'fixed', sec: 30 },
      weight: '35kg',
      tempo: '0-X-4-0',
      notes: 'Rest as long as you need to do push ups.',
    })
  })

  it('маркер списка — любой из -, * и +; жирный ключ — и **rest**:', () => {
    const w = ok(`**prep:** 00:05
## A
* 10 Squats
  + **rest**: free
  * Keep the back straight.
+ 00:30 Plank
  - video: https://example.com/p`)
    expect(w.prep).toBe(5)
    expect(w.sections[0]!.exercises).toMatchObject([
      { name: 'Squats', rest: { t: 'free' }, notes: 'Keep the back straight.' },
      { name: 'Plank', video: 'https://example.com/p' },
    ])
  })

  it('заметки: каждый пункт — своя строка, строка без маркера под пунктом — его перенос', () => {
    const notes = (body: string) => ok(`## A\n- 10 Squats\n${body}`).sections[0]!.exercises[0]!.notes
    expect(notes('  - First note,\n    wrapped.\n  - Second note.')).toBe('First note, wrapped.\nSecond note.')
    // Старый вид, без маркеров: строки как были.
    expect(notes('  First line,\n  second line.')).toBe('First line,\nsecond line.')
  })

  it('свойства во вложенном списке проверяются так же', () => {
    expect(errors('## A\n- 10 Squats\n  - **tempo:** slow\n  - rest: 2 min\n  - **rest:** 01:00')).toEqual([
      [3, 'badTempo'],
      [4, 'badRest'],
      [5, 'duplicate'],
    ])
  })

  it('на каждую сторону — /side, /arm, /leg; с alt нельзя', () => {
    const e = (v: string) => ok(`## A\n- ${v} Plank`).sections[0]!.exercises[0]!
    expect(e('00:30/arm')).toMatchObject({ sides: 'each', limb: 'arm', volume: { sec: 30 } })
    expect(e('12/leg')).toMatchObject({ sides: 'each', limb: 'leg', volume: { reps: 12 } })
    expect(e('12/Side')).toMatchObject({ sides: 'each', limb: 'side' })
    expect(e('12')).not.toHaveProperty('limb')
    expect(errors('## A\n- 12/arm alt Lunge\n- 12/hand Lunge')).toEqual([
      [2, 'sideAndAlt'],
      [3, 'badVolume'],
    ])
  })

  it('«alt» без названия после него — это название', () => {
    expect(ok('## A\n- 10 alt').sections[0]!.exercises[0]).toMatchObject({ name: 'alt', sides: 'none' })
    expect(ok('## A\n- 10 Alternating Lunges').sections[0]!.exercises[0]).toMatchObject({
      name: 'Alternating Lunges',
      sides: 'none',
    })
  })

  it('терпит ограду ```markdown, \\r\\n и BOM', () => {
    const w = ok('﻿```markdown\r\n# W\r\n## A x2\r\n- 10 Squats\r\n```\r\n')
    expect(w.title).toBe('W')
    expect(w.sections[0]!.exercises[0]!.name).toBe('Squats')
  })

  it('время не в формате мм:сс — ошибка, а не повторения', () => {
    expect(errors('## A\n- 1:30 Plank\n- 20s Plank\n- 00:75 Plank\n- 0 Squats\n- 00:00 Plank')).toEqual([
      [2, 'badVolume'],
      [3, 'badVolume'],
      [4, 'badVolume'],
      [5, 'badVolume'],
      [6, 'badVolume'],
    ])
  })

  it('ошибки с номерами строк', () => {
    expect(
      errors(`# W
Some intro text
- 10 Squats
## A x0
- 10 Squats
## B x3
- 10/side alt Lunges
- 10
- 10 Squats
  tempo: slow
  rest: 2 min
  rest: 02:00
  video: example.com
  weight:
## C
# Second title`),
    ).toEqual([
      [2, 'unexpected'],
      [3, 'noSection'],
      [4, 'badSection'],
      [7, 'sideAndAlt'],
      [8, 'noName'],
      [10, 'badTempo'],
      [11, 'badRest'],
      [12, 'duplicate'],
      [13, 'badVideo'],
      [14, 'emptyValue'],
      [15, 'emptySection'],
      [16, 'badTitle'],
    ])
  })

  it('свойства упражнения с ошибкой не дают лишних ошибок', () => {
    expect(errors('## A\n- 1:30 Plank\n  rest: 01:00\n  note')).toEqual([[2, 'badVolume']])
  })

  it('подготовка — prep: мм:сс до первого блока, без строки — без подготовки', () => {
    expect(ok('# W\n\nprep: 00:10\n\n## A\n- 10 Squats').prep).toBe(10)
    expect(ok('prep: 00:10\n# W\n## A\n- 10 Squats')).toMatchObject({ title: 'W', prep: 10 })
    expect(ok('Prep: 00:00\n## A\n- 10 Squats').prep).toBe(0)
    expect(ok('## A\n- 10 Squats').prep).toBeUndefined()
    expect(errors('prep: 0:10\n## A\n- 10 Squats')).toEqual([[1, 'badPrep']])
    expect(errors('prep: 00:10\nprep: 00:20\n## A\n- 10 Squats')).toEqual([[2, 'duplicate']])
    expect(errors('## A\n- 10 Squats\nprep: 00:10')).toEqual([[3, 'badPrep']])
    // С отступом под упражнением — просто заметка.
    expect(ok('## A\n- 10 Squats\n  prep: 00:10').sections[0]!.exercises[0]!.notes).toBe('prep: 00:10')
  })

  it('строка с отступом не под упражнением', () => {
    expect(errors('# W\n  note\n## A\n  rest: 01:00\n- 10 Squats')).toEqual([
      [2, 'orphan'],
      [4, 'orphan'],
    ])
  })

  it('пусто — ошибка', () => {
    expect(errors('')).toEqual([[0, 'empty']])
    expect(errors('# Only title')).toEqual([[0, 'empty']])
  })

  it('раундов в блоке не больше 50: x100000 не развернётся в сотни тысяч отрезков', () => {
    expect(ok('## A x50\n- 10 Squats').sections[0]!.rounds).toBe(50)
    expect(errors('## A x51\n- 10 Squats\n## B x100000\n- 1:30 Plank')).toEqual([
      [1, 'tooManyRounds'],
      [3, 'tooManyRounds'],
      [4, 'badVolume'], // упражнения под таким заголовком всё равно проверяются
    ])
  })

  it('отдых диапазоном наоборот — ошибка', () => {
    expect(errors('## A\n- 10 Squats\n  rest: 02:00-01:00')).toEqual([[3, 'badRest']])
  })
})
