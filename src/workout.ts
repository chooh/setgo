import { parseWorkout, type Exercise, type Workout } from './workoutFormat'

/**
 * Интервалы — раунды и циклы; секундомер (For Time) считает вверх, таймер (AMRAP) — вниз;
 * тренировка — по тексту в формате SetGo (см. workoutFormat.ts).
 */
export type Mode = 'intervals' | 'up' | 'down' | 'workout'

export type Settings = {
  mode: Mode
  prep: number
  work: number
  rest: number
  rounds: number
  cycles: number
  cycleRest: number
  /** Предел секундомера, 0 — без предела. */
  cap: number
  /** Длительность таймера. */
  countdown: number
  /** Текст тренировки. */
  workout: string
}

const MODES: readonly Mode[] = ['intervals', 'up', 'down', 'workout']

/**
 * Настройки из хранилища: недостающие поля (запись старой версии) — по умолчанию,
 * неизвестный режим (запись более новой версии, испорченная запись) — интервалы.
 * Иначе экран настройки упал бы на FIELDS[mode]. Пустой текст тренировки — тоже пример.
 */
export function normalizeSettings(raw: Partial<Settings>): Settings {
  const s = { ...DEFAULTS, ...raw }
  if (typeof s.workout !== 'string' || !s.workout.trim()) s.workout = DEFAULTS.workout
  return MODES.includes(s.mode) ? s : { ...s, mode: 'intervals' }
}

/** Числовые настройки — те, что меняются кнопками ±. */
export type NumKey = Exclude<keyof Settings, 'mode' | 'workout'>

export type BlockType = 'prep' | 'work' | 'rest' | 'long'

/** Упражнение тренировки по тексту в отрезке работы. */
export type Step = Omit<Exercise, 'rest' | 'sides'> & {
  /** Блок формата: буква и сколько в нём раундов (x3). */
  section: string
  rounds: number
  /** Сторона: L и R — по очереди, alt — чередуются внутри подхода. */
  side?: 'L' | 'R' | 'alt'
}

/**
 * Один отрезок тренировки: тип, длительность в секундах, номер раунда и цикла.
 * В тренировке по тексту раунд — раунд блока формата (x3), цикл — номер блока; сколько их
 * всего — rn и cn (у интервалов — в настройках), ids — буквы блока и последнего блока:
 * на табло цикл буквами, как в тексте («B/C»).
 * up — секундомер: на табло прошедшее время, а не оставшееся.
 * open — отрезок без конца (повторения, отдых «сколько нужно»): секундомер длиной OPEN,
 * но сам таймер с него не уходит — дальше только по кнопке. min — отдых диапазоном:
 * с этой секунды можно идти, сигнал; в конце (d) переход сам.
 */
export type Block = {
  t: BlockType
  d: number
  r: number
  c: number
  rn?: number
  cn?: number
  ids?: [string, string]
  up?: boolean
  open?: boolean
  min?: number
  ex?: Step
}

/**
 * Длительность секундомера без предела — 99:59, больше на табло не помещается (5 знаков).
 * Конечная, а не Infinity: так таймер, сохранение в localStorage (JSON) и восстановление
 * работают без особых случаев, а забытый секундомер For Time сам закончится. Отрезок
 * тренировки по тексту, который ждёт кнопки (open), сам не закончится никогда.
 */
export const OPEN = 99 * 60 + 59

/**
 * Секундомер без предела: у него нет «Осталось», заливки и длительности в «Далее».
 * Просто 99:59 — не он: `- 99:59 Plank` — обычный отсчёт.
 */
export const isOpen = (b: Block) => !!b.open || (!!b.up && b.d === OPEN)

/** Сколько повторений в отрезке; не на повторения — undefined. */
export const repsOf = (b?: Block) => (b?.ex && 'reps' in b.ex.volume ? b.ex.volume.reps : undefined)

/** Сколько осталось до конца, известно, только если впереди нет отрезков без конца. */
export const knownRemaining = (blocks: Block[], idx: number) => !blocks.slice(idx).some(isOpen)

/**
 * Основной блок AMRAP и For Time: его время и есть результат. На табло у него «Стоп»
 * вместо «вперёд», а случайный свайп или стрелка назад его не обнуляют.
 */
export const isResultBlock = (mode: Mode, blocks: Block[], idx: number) =>
  (mode === 'up' || mode === 'down') && idx === blocks.length - 1

/** Ширина секундомера без предела в полосе блоков — как у десяти минут, иначе подготовка рядом не видна. */
export const OPEN_PREVIEW = 600

export type Field = {
  k: NumKey
  type: 'time' | 'count'
  min: number
  max: number
  color?: string
  /** 0 — без предела, показывается как «∞». */
  zeroIsOpen?: boolean
}

export const DEFAULTS: Settings = {
  mode: 'intervals',
  prep: 10,
  work: 40,
  rest: 20,
  rounds: 8,
  cycles: 3,
  cycleRest: 60,
  cap: 0,
  countdown: 600,
  // Пример: «Свободный» сразу можно начать, а формат виден на деле.
  workout: `# Workout

prep: 00:10

## A x3
- 00:40 Plank
- 15 Squats
  - rest: 01:00
- 00:20/side Side Plank
  - rest: 01:00`,
}

const PREP: Field = { k: 'prep', type: 'time', min: 0, max: 120, color: 'var(--prep)' }

export const FIELDS: Record<Mode, Field[]> = {
  intervals: [
    PREP,
    { k: 'work', type: 'time', min: 5, max: 3600, color: 'var(--work)' },
    { k: 'rest', type: 'time', min: 0, max: 600, color: 'var(--rest)' },
    { k: 'rounds', type: 'count', min: 1, max: 50 },
    { k: 'cycles', type: 'count', min: 1, max: 20 },
    { k: 'cycleRest', type: 'time', min: 0, max: 900, color: 'var(--long)' },
  ],
  up: [PREP, { k: 'cap', type: 'time', min: 0, max: 3600, color: 'var(--work)', zeroIsOpen: true }],
  down: [PREP, { k: 'countdown', type: 'time', min: 5, max: 3600, color: 'var(--work)' }],
  // Подготовка — в самом тексте (prep: 00:10), настроек нет.
  workout: [],
}

export type PresetId = 'tabata' | 'hiit' | 'boxing' | 'emom' | 'amrap' | 'fortime' | 'free'

/**
 * Пресет выставляет свои значения и выбран, пока все они совпадают с настройками.
 * AMRAP, For Time и «Свободный» задают только режим: время, лимит и текст тренировки
 * у них свои и запоминаются, а кнопка горит, пока выбран режим.
 */
export const PRESETS: { id: PresetId; v: Partial<Settings> }[] = [
  { id: 'tabata', v: { mode: 'intervals', prep: 10, work: 20, rest: 10, rounds: 8, cycles: 1, cycleRest: 60 } },
  { id: 'hiit', v: { mode: 'intervals', prep: 10, work: 40, rest: 20, rounds: 8, cycles: 3, cycleRest: 60 } },
  { id: 'boxing', v: { mode: 'intervals', prep: 10, work: 180, rest: 60, rounds: 12, cycles: 1, cycleRest: 60 } },
  { id: 'emom', v: { mode: 'intervals', prep: 10, work: 60, rest: 0, rounds: 10, cycles: 1, cycleRest: 60 } },
  { id: 'amrap', v: { mode: 'down' } },
  { id: 'fortime', v: { mode: 'up' } },
  { id: 'free', v: { mode: 'workout' } },
]

export const COLORS: Record<BlockType, string> = {
  prep: 'var(--prep)',
  work: 'var(--work)',
  rest: 'var(--rest)',
  long: 'var(--long)',
}

export function fmt(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const m = Math.floor(s / 60)
  return String(m).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0')
}

/**
 * Разворачивает настройки в плоский список блоков. После последнего раунда цикла
 * идёт длинный отдых (или обычный, если длинный выключен); после последнего раунда
 * последнего цикла — ничего. У секундомера и таймера — подготовка и один блок работы.
 * Тренировка по тексту — со своей подготовкой из текста, с ошибками — пустой список.
 */
export function build(s: Settings): Block[] {
  if (s.mode === 'workout') {
    const parsed = parseWorkout(s.workout)
    return parsed.ok ? expand(parsed.workout) : []
  }
  const b: Block[] = []
  if (s.prep > 0) b.push({ t: 'prep', d: s.prep, r: 1, c: 1 })
  if (s.mode === 'up') return [...b, { t: 'work', d: s.cap || OPEN, r: 1, c: 1, up: true }]
  if (s.mode === 'down') return [...b, { t: 'work', d: s.countdown, r: 1, c: 1 }]
  for (let c = 1; c <= s.cycles; c++) {
    for (let r = 1; r <= s.rounds; r++) {
      b.push({ t: 'work', d: s.work, r, c })
      const lastRound = r === s.rounds
      if (!lastRound && s.rest > 0) b.push({ t: 'rest', d: s.rest, r, c })
      if (lastRound && c < s.cycles) {
        if (s.cycleRest > 0) b.push({ t: 'long', d: s.cycleRest, r, c })
        else if (s.rest > 0) b.push({ t: 'rest', d: s.rest, r, c })
      }
    }
  }
  return b
}

/**
 * Тренировка по тексту — отрезками: подготовка (если есть), раунды каждого блока, в раунде
 * упражнения по порядку, после упражнения его отдых. Упражнение на каждую сторону — два
 * отрезка подряд, без паузы: смена стороны — только сигнал перехода. Отдыха после самого
 * последнего упражнения нет.
 */
export function expand(w: Workout): Block[] {
  const b: Block[] = []
  const cn = w.sections.length
  const lastId = w.sections.at(-1)?.id ?? ''
  const first = w.sections[0]
  if (w.prep && first) b.push({ t: 'prep', d: w.prep, r: 1, c: 1, rn: first.rounds, cn, ids: [first.id, lastId] })
  w.sections.forEach((s, si) => {
    const c = si + 1
    const ids: [string, string] = [s.id, lastId]
    for (let r = 1; r <= s.rounds; r++) {
      // На табло раунд — раунд блока, цикл — блок.
      const at = { r, c, rn: s.rounds, cn, ids }
      s.exercises.forEach((e, ei) => {
        const { rest, sides, ...info } = e
        const step: Step = { ...info, section: s.id, rounds: s.rounds }
        const work = (side?: Step['side']): Block => {
          const ex = side ? { ...step, side } : step
          return 'sec' in e.volume ? { t: 'work', d: e.volume.sec, ...at, ex } : { t: 'work', d: OPEN, ...at, up: true, open: true, ex }
        }
        if (sides === 'each') b.push(work('L'), work('R'))
        else b.push(work(sides === 'alt' ? 'alt' : undefined))

        const last = c === cn && r === s.rounds && ei === s.exercises.length - 1
        if (last) return
        if (rest.t === 'fixed') b.push({ t: 'rest', d: rest.sec, ...at })
        else if (rest.t === 'range') b.push({ t: 'rest', d: rest.max, min: rest.min, ...at })
        else if (rest.t === 'free') b.push({ t: 'rest', d: OPEN, ...at, up: true, open: true })
      })
    }
  })
  return b
}

export const totalSeconds = (blocks: Block[]) => blocks.reduce((a, x) => a + x.d, 0)

export const clamp = (f: Field, value: number) => Math.min(f.max, Math.max(f.min, value))

/**
 * Шаг кнопок ±: 5 секунд до минуты, 15 секунд — после. Значение, введённое
 * с клавиатуры не по сетке (0:47), сначала встаёт на ближайшее по пути (0:50 или 0:45).
 */
export function stepped(f: Field, value: number, dir: 1 | -1): number {
  let step = 1
  if (f.type === 'time') step = (dir > 0 ? value >= 60 : value > 60) ? 15 : 5
  const snapped = (dir > 0 ? Math.floor : Math.ceil)(value / step) * step
  return clamp(f, snapped + dir * step)
}

/** Сколько цифр вводится с клавиатуры: у времени мм:сс, у счётчиков — две. */
export const entryWidth = (f: Field) => (f.type === 'time' ? 4 : 2)

/**
 * Цифры, введённые с клавиатуры, — в значение поля, без ограничений.
 * У времени последние две цифры — секунды, остальные — минуты:
 * «130» — 1:30, «90» — тоже 1:30.
 */
export function fromDigits(f: Field, digits: string): number {
  const n = Number(digits)
  return f.type === 'time' ? Math.floor(n / 100) * 60 + (n % 100) : n
}

/** Цифры ввода как на табло: время — мм:сс с нулями слева («13» — 00:13). */
export function showDigits(f: Field, digits: string): string {
  if (f.type !== 'time') return digits
  const d = digits.padStart(4, '0')
  return d.slice(0, 2) + ':' + d.slice(2)
}

export const matchesPreset = (s: Settings, v: Partial<Settings>) =>
  (Object.keys(v) as (keyof Settings)[]).every(k => s[k] === v[k])
