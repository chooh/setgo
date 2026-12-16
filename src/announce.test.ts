import { expect, it } from 'vitest'
import { blockPhrase, speechLang } from './announce'
import { build, DEFAULTS, expand } from './workout'
import { parseWorkout } from './workoutFormat'

/** Все фразы тренировки по тексту, блок за блоком. */
function phrases(text: string) {
  const r = parseWorkout(text)
  if (!r.ok) throw new Error(JSON.stringify(r.errors))
  const blocks = expand(r.workout)
  return blocks.map((_, i) => blockPhrase(blocks, i)?.text)
}

it('упражнение: название, объём и сторона; на отдыхе — что дальше', () => {
  expect(
    phrases(`prep: 00:10

## A x1
- 00:40 Plank
  - rest: 00:20
- 15 Squats
  - rest: 01:00
- 00:20/side Side Plank
  - rest: 00:30
- 10/arm Row
  - rest: 00:30
- 20 alt Lunge
  - rest: 00:30
- 01:30 Hold
  - rest: 00:30
- 1 Burpee`),
  ).toEqual([
    'Next: Plank',
    'Plank, 40 seconds',
    'Rest. Next: Squats',
    'Squats, 15 reps',
    'Rest. Next: Side Plank',
    'Side Plank, 20 seconds, left side',
    'right side',
    'Rest. Next: Row',
    'Row, 10 reps, left arm',
    'right arm',
    'Rest. Next: Lunge',
    'Lunge, 20 reps, alternating',
    'Rest. Next: Hold',
    'Hold, 1 minute 30 seconds',
    'Rest. Next: Burpee',
    'Burpee, 1 rep',
  ])
})

it('русские названия — по-русски, с нужными окончаниями и родом', () => {
  expect(
    phrases(`## A x1
- 01:00/leg Выпады
  - rest: 00:30
- 21 Приседания
  - rest: 00:30
- 00:02 Вдох`),
  ).toEqual([
    'Выпады, одна минута, левая нога',
    'правая нога',
    'Отдых. Дальше: Приседания',
    'Приседания, 21 повторение',
    'Отдых. Дальше: Вдох',
    'Вдох, две секунды',
  ])
})

it('язык фразы — по названию упражнения', () => {
  expect(speechLang('Squats')).toBe('en')
  expect(speechLang('Приседания')).toBe('ru')
  expect(speechLang('Присідання')).toBe('uk')
  expect(speechLang('Віджимання')).toBe('uk')
})

it('у интервалов фраз нет — голос говорит «Work» и «Rest»', () => {
  const blocks = build(DEFAULTS)
  expect(blocks.map((_, i) => blockPhrase(blocks, i))).toEqual(blocks.map(() => null))
})
