export type Settings = {
  prep: number
  work: number
  rest: number
  rounds: number
  cycles: number
  cycleRest: number
}

export type BlockType = 'prep' | 'work' | 'rest' | 'long'

/** Один отрезок тренировки: тип, длительность в секундах, номер раунда и цикла. */
export type Block = { t: BlockType; d: number; r: number; c: number }

export type Field = {
  k: keyof Settings
  label: string
  type: 'time' | 'count'
  min: number
  max: number
  color?: string
}

export const DEFAULTS: Settings = { prep: 10, work: 40, rest: 20, rounds: 8, cycles: 3, cycleRest: 60 }

export const FIELDS: Field[] = [
  { k: 'prep', label: 'Подготовка', type: 'time', min: 0, max: 120, color: 'var(--prep)' },
  { k: 'work', label: 'Работа', type: 'time', min: 5, max: 3600, color: 'var(--work)' },
  { k: 'rest', label: 'Отдых', type: 'time', min: 0, max: 600, color: 'var(--rest)' },
  { k: 'rounds', label: 'Раунды', type: 'count', min: 1, max: 50 },
  { k: 'cycles', label: 'Циклы', type: 'count', min: 1, max: 20 },
  { k: 'cycleRest', label: 'Отдых между циклами', type: 'time', min: 0, max: 900, color: 'var(--long)' },
]

export const PRESETS: { name: string; v: Settings }[] = [
  { name: 'Табата', v: { prep: 10, work: 20, rest: 10, rounds: 8, cycles: 1, cycleRest: 60 } },
  { name: 'HIIT', v: { prep: 10, work: 40, rest: 20, rounds: 8, cycles: 3, cycleRest: 60 } },
  { name: 'Бокс', v: { prep: 10, work: 180, rest: 60, rounds: 12, cycles: 1, cycleRest: 60 } },
  { name: 'EMOM', v: { prep: 10, work: 60, rest: 0, rounds: 10, cycles: 1, cycleRest: 60 } },
]

export const NAMES: Record<BlockType, string> = {
  prep: 'Подготовка',
  work: 'Работа',
  rest: 'Отдых',
  long: 'Длинный отдых',
}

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
 * последнего цикла — ничего.
 */
export function build(s: Settings): Block[] {
  const b: Block[] = []
  if (s.prep > 0) b.push({ t: 'prep', d: s.prep, r: 1, c: 1 })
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

export const totalSeconds = (blocks: Block[]) => blocks.reduce((a, x) => a + x.d, 0)

/** Шаг кнопок ±: 5 секунд до минуты, 15 секунд — после. */
export function stepped(f: Field, value: number, dir: 1 | -1): number {
  let step = 1
  if (f.type === 'time') step = (dir > 0 ? value >= 60 : value > 60) ? 15 : 5
  return Math.min(f.max, Math.max(f.min, value + dir * step))
}

export const matchesPreset = (s: Settings, v: Settings) =>
  (Object.keys(v) as (keyof Settings)[]).every(k => s[k] === v[k])

export function blockMeta(b: Block, s: Settings): string {
  if (b.t === 'prep') return 'Приготовьтесь'
  if (b.t === 'long') return `Цикл ${b.c} завершён`
  return `Раунд ${b.r} из ${s.rounds}` + (s.cycles > 1 ? `, цикл ${b.c} из ${s.cycles}` : '')
}
