import { describe, expect, it } from 'vitest'
import { DEFAULTS, FIELDS, OPEN, build, fmt, fromDigits, isOpen, knownRemaining, showDigits, stepped, totalSeconds } from './workout'

const field = (k: string) => FIELDS.intervals.find(f => f.k === k)!

describe('build', () => {
  it('без отдыха после последнего раунда и с длинным отдыхом между циклами', () => {
    const b = build({ ...DEFAULTS, prep: 10, work: 20, rest: 10, rounds: 2, cycles: 2, cycleRest: 60 })
    expect(b.map(x => x.t)).toEqual(['prep', 'work', 'rest', 'work', 'long', 'work', 'rest', 'work'])
    expect(totalSeconds(b)).toBe(10 + 20 + 10 + 20 + 60 + 20 + 10 + 20)
  })

  it('без длинного отдыха между циклами ставит обычный', () => {
    const b = build({ ...DEFAULTS, prep: 0, work: 20, rest: 10, rounds: 1, cycles: 2, cycleRest: 0 })
    expect(b.map(x => x.t)).toEqual(['work', 'rest', 'work'])
  })

  it('секундомер — подготовка и блок до предела, без предела — «открытый»', () => {
    expect(build({ ...DEFAULTS, mode: 'up', prep: 10, cap: 600 })).toEqual([
      { t: 'prep', d: 10, r: 1, c: 1 },
      { t: 'work', d: 600, r: 1, c: 1, up: true },
    ])
    expect(build({ ...DEFAULTS, mode: 'up', prep: 0, cap: 0 })).toEqual([{ t: 'work', d: OPEN, r: 1, c: 1, up: true }])
  })

  it('таймер — подготовка и один блок', () => {
    const b = build({ ...DEFAULTS, mode: 'down', prep: 5, countdown: 90 })
    expect(b.map(x => [x.t, x.d])).toEqual([
      ['prep', 5],
      ['work', 90],
    ])
  })

  it('тренировка по тексту с ошибками — пустой список', () => {
    expect(build({ ...DEFAULTS, mode: 'workout', workout: '## A\n- 1:30 Plank' })).toEqual([])
  })

  it('EMOM — подряд одна работа', () => {
    const b = build({ ...DEFAULTS, prep: 10, work: 60, rest: 0, rounds: 3, cycles: 1, cycleRest: 60 })
    expect(b.map(x => x.t)).toEqual(['prep', 'work', 'work', 'work'])
  })
})

describe('stepped', () => {
  it('шаг 5 с до минуты и 15 с после', () => {
    expect(stepped(field('work'), 55, 1)).toBe(60)
    expect(stepped(field('work'), 60, 1)).toBe(75)
    expect(stepped(field('work'), 75, -1)).toBe(60)
    expect(stepped(field('work'), 60, -1)).toBe(55)
  })

  it('значение не по сетке сначала встаёт на сетку', () => {
    expect(stepped(field('work'), 47, 1)).toBe(50)
    expect(stepped(field('work'), 47, -1)).toBe(45)
    expect(stepped(field('work'), 62, 1)).toBe(75)
    expect(stepped(field('work'), 62, -1)).toBe(60)
  })

  it('не выходит за границы', () => {
    expect(stepped(field('work'), 5, -1)).toBe(5)
    expect(stepped(field('rounds'), 50, 1)).toBe(50)
  })
})

describe('тренировка по тексту', () => {
  const text = `# W
prep: 00:10
## A x2
- 00:20/side Iso Hold
- 15 alt Lunge
  tempo: 2-0-X-0
  rest: 01:30-02:00
## B
- 10/side Row
  weight: 3 kg
  rest: free
- 00:30 Plank
  rest: 01:00`
  // Подготовка в настройках у тренировки по тексту не действует: только prep: в тексте.
  const blocks = build({ ...DEFAULTS, mode: 'workout', prep: 30, workout: text })

  it('подготовка, раунды блоков, стороны подряд, отдых после упражнения, кроме самого последнего', () => {
    expect(blocks.map(b => [b.t, b.d, b.ex?.name, b.ex?.side])).toEqual([
      ['prep', 10, undefined, undefined],
      ['work', 20, 'Iso Hold', 'L'],
      ['work', 20, 'Iso Hold', 'R'],
      ['work', OPEN, 'Lunge', 'alt'],
      ['rest', 120, undefined, undefined],
      ['work', 20, 'Iso Hold', 'L'],
      ['work', 20, 'Iso Hold', 'R'],
      ['work', OPEN, 'Lunge', 'alt'],
      ['rest', 120, undefined, undefined],
      ['work', OPEN, 'Row', 'L'],
      ['work', OPEN, 'Row', 'R'],
      ['rest', OPEN, undefined, undefined],
      ['work', 30, 'Plank', undefined],
    ])
  })

  it('на табло раунд — раунд блока (x2), цикл — блок буквами из последней', () => {
    expect(blocks.map(b => `${b.r}/${b.rn} ${b.c}/${b.cn} ${b.ids?.join('/')}`)).toEqual([
      '1/2 1/2 A/B', // подготовка — как начало первого блока
      '1/2 1/2 A/B',
      '1/2 1/2 A/B',
      '1/2 1/2 A/B',
      '1/2 1/2 A/B', // отдых — в своём раунде
      '2/2 1/2 A/B',
      '2/2 1/2 A/B',
      '2/2 1/2 A/B',
      '2/2 1/2 A/B',
      '1/1 2/2 B/B',
      '1/1 2/2 B/B',
      '1/1 2/2 B/B',
      '1/1 2/2 B/B',
    ])
  })

  it('повторения и отдых «сколько нужно» — секундомеры, диапазон — до максимума с минимумом', () => {
    expect(blocks[3]).toMatchObject({ up: true, open: true, ex: { volume: { reps: 15 }, tempo: '2-0-X-0' } })
    expect(blocks[4]).toEqual({ t: 'rest', d: 120, min: 90, r: 1, c: 1, rn: 2, cn: 2, ids: ['A', 'B'] })
    expect(blocks[9]!.ex).toEqual({
      name: 'Row',
      volume: { reps: 10 },
      limb: 'side',
      weight: '3 kg',
      section: 'B',
      rounds: 1,
      side: 'L',
    })
    expect(blocks[11]).toEqual({ t: 'rest', d: OPEN, r: 1, c: 2, rn: 1, cn: 2, ids: ['B', 'B'], up: true, open: true })
  })

  it('99:59 в тексте — обычный отсчёт, а не секундомер без предела', () => {
    const [plank, rest] = build({ ...DEFAULTS, mode: 'workout', workout: '## A x2\n- 99:59 Plank\n  rest: 99:59' })
    expect(isOpen(plank!)).toBe(false)
    expect(isOpen(rest!)).toBe(false)
    expect(isOpen(build({ ...DEFAULTS, mode: 'up', prep: 0, cap: 0 })[0]!)).toBe(true)
  })

  it('«Осталось» известно, только если впереди нет секундомеров без предела', () => {
    expect(knownRemaining(blocks, 0)).toBe(false)
    expect(knownRemaining(blocks, 12)).toBe(true)
  })
})

it('fmt', () => {
  expect(fmt(0)).toBe('00:00')
  expect(fmt(75)).toBe('01:15')
  expect(fmt(-3)).toBe('00:00')
})

it('ввод с клавиатуры: две последние цифры времени — секунды', () => {
  expect(fromDigits(field('work'), '130')).toBe(90)
  expect(fromDigits(field('work'), '90')).toBe(90)
  expect(fromDigits(field('work'), '1000')).toBe(600)
  expect(fromDigits(field('work'), '')).toBe(0)
  expect(fromDigits(field('rounds'), '12')).toBe(12)
  expect(showDigits(field('work'), '13')).toBe('00:13')
  expect(showDigits(field('work'), '130')).toBe('01:30')
  expect(showDigits(field('rounds'), '7')).toBe('7')
})
