import { describe, expect, it } from 'vitest'
import { DEFAULTS, FIELDS, OPEN, build, fmt, fromDigits, showDigits, stepped, totalSeconds } from './workout'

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
