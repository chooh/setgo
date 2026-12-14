/**
 * Текстовый формат тренировки (Markdown), см. workout-format.md:
 *
 *   # Название
 *   ## A x3 — Название блока
 *   - 00:20/side Split Squat Iso Hold      (а ещё /arm и /leg)
 *   - 20 alt Kneel to Squat
 *     - tempo: 2-0-2-0
 *     - **rest:** 01:30-02:00
 *     - Остальные пункты под упражнением — заметки тренера.
 *
 * Свойства и заметки — вложенным списком: после рендера Markdown каждое на своей строке
 * (строки с отступом без маркера Markdown склеивает в абзац; их парсер тоже понимает).
 * Маркер списка — любой из -, *, +; ключ можно выделить жирным.
 *
 * Разбор строгий: всё, что не по формату, — ошибка с номером строки. Текст обычно пишет
 * нейросеть из программы тренера, и молча проглоченная строка — потерянное упражнение.
 */

/** Повторения (ждём «Готово») или время в секундах (переход сам). */
export type Volume = { reps: number } | { sec: number }

/** each — значение на одну сторону, обе по очереди; alt — стороны чередуются, значение на обе. */
export type Sides = 'none' | 'each' | 'alt'

/** Чем «сторона» у each: /side, /arm, /leg — на табло «Left Side», «Left Arm», «Left Leg». */
export type Limb = 'side' | 'arm' | 'leg'

/** Отдых после упражнения: free — секундомер до «Go», range — можно идти с min, не дольше max. */
export type Rest = { t: 'none' } | { t: 'fixed'; sec: number } | { t: 'range'; min: number; max: number } | { t: 'free' }

export type Exercise = {
  name: string
  volume: Volume
  sides: Sides
  /** Только у each. */
  limb?: Limb
  rest: Rest
  /** Э-П-К-П, например 2-0-X-0. */
  tempo?: string
  weight?: string
  video?: string
  /** Строки заметки через перевод строки. */
  notes?: string
}

/** Блок формата (## A x3): упражнения по порядку — один раунд. */
export type Section = { id: string; rounds: number; title?: string; exercises: Exercise[] }

/** prep — подготовка перед первым упражнением, с; нет строки prep: — без подготовки. */
export type Workout = { title?: string; prep?: number; sections: Section[] }

export type ParseErrorCode =
  /** Строка не заголовок, не упражнение и не свойство с отступом. */
  | 'unexpected'
  /** Заголовок блока не по форме «## A x3 — название» или x0. */
  | 'badSection'
  /** Раундов в блоке больше MAX_ROUNDS. */
  | 'tooManyRounds'
  /** Название тренировки не в начале или второе. */
  | 'badTitle'
  /** Упражнение до первого блока. */
  | 'noSection'
  /** Объём не повторения и не мм:сс, или ноль. */
  | 'badVolume'
  /** Нет названия упражнения. */
  | 'noName'
  /** /side (/arm, /leg) и alt вместе. */
  | 'sideAndAlt'
  /** Строка с отступом не под упражнением. */
  | 'orphan'
  /** Свойство указано дважды. */
  | 'duplicate'
  | 'badTempo'
  | 'badRest'
  | 'badVideo'
  /** prep: не мм:сс или после первого блока. */
  | 'badPrep'
  /** Пустое значение свойства. */
  | 'emptyValue'
  /** Блок без упражнений. */
  | 'emptySection'
  /** Ни одного блока. */
  | 'empty'

/** line — с единицы; 0 — ошибка всего текста. */
export type ParseError = { line: number; code: ParseErrorCode }

export type ParseResult = { ok: true; workout: Workout } | { ok: false; errors: ParseError[] }

const TIME = /^(\d{2}):([0-5]\d)$/

/**
 * Больше раундов в блоке не бывает — как у интервалов. Без предела опечатка (x100000)
 * развернулась бы в сотни тысяч отрезков, и экран настройки зависал бы на каждой букве.
 */
export const MAX_ROUNDS = 50

/** мм:сс в секунды, иначе null. «1:30», «90s» и просто числа — не время. */
export function parseTime(s: string): number | null {
  const m = TIME.exec(s)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

const SECTION = /^##\s+([A-Za-z])(?:\s+[xX×](\d+))?(?:\s+[—–-]\s*(.*))?$/
/** Пункт списка: упражнение, а с отступом — свойство или заметка. */
const ITEM = /^[-*+]\s+(.*)$/
const VOLUME = /^(\d+|\d{2}:\d{2})(?:\/(side|arm|leg))?$/i
const TEMPO = /^(\d+|X)\s*-\s*(\d+|X)\s*-\s*(\d+|X)\s*-\s*(\d+|X)$/i
// «ключ: значение»; ключ можно выделить жирным: **rest:** 02:00 или **rest**: 02:00.
const PROPERTY = /^(?:\*\*)?(tempo|weight|rest|video)(?:\*\*\s*:|\s*:(?:\*\*)?)\s*(.*)$/i
const PREP = /^(?:\*\*)?prep(?:\*\*\s*:|\s*:(?:\*\*)?)\s*(.*)$/i

type Key = 'tempo' | 'weight' | 'rest' | 'video'

export function parseWorkout(text: string): ParseResult {
  const errors: ParseError[] = []
  const workout: Workout = { sections: [] }
  let section: Section | undefined
  /** Строка заголовка каждого блока — чтобы показать, где пустой блок. */
  const headers = new Map<Section, number>()
  /** Блоки, где есть хоть одна строка упражнения, пусть и с ошибкой: они не пустые. */
  const filled = new Set<Section>()
  let exercise: Exercise | undefined
  let notes: string[] = []
  /** Последняя заметка — пункт списка: строка без маркера под ней — её перенос. */
  let noteItem = false
  const seen = new Set<Key>()
  /** Строка упражнения с ошибкой: её свойства пропускаем, ошибка уже есть. */
  let broken = false
  const fail = (line: number, code: ParseErrorCode) => errors.push({ line, code })

  const closeExercise = () => {
    if (exercise && notes.length) exercise.notes = notes.join('\n')
    exercise = undefined
    notes = []
    noteItem = false
    seen.clear()
    broken = false
  }

  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/)
  lines.forEach((raw, i) => {
    const n = i + 1
    const line = raw.trimEnd()
    // Пустые строки и ограда ```markdown, в которую нейросеть любит заворачивать ответ.
    if (!line.trim() || /^\s*```/.test(line)) return

    if (/^\s/.test(line)) {
      if (broken) return
      if (!exercise) return fail(n, 'orphan')
      const item = ITEM.exec(line.trim())
      const body = item ? item[1]!.trim() : line.trim()
      const prop = PROPERTY.exec(body)
      if (!prop) {
        if (!item && noteItem) notes[notes.length - 1] += ' ' + body
        else {
          notes.push(body)
          noteItem = !!item
        }
        return
      }
      noteItem = false
      const key = prop[1]!.toLowerCase() as Key
      const value = prop[2]!.trim()
      if (seen.has(key)) return fail(n, 'duplicate')
      seen.add(key)
      if (!value) return fail(n, 'emptyValue')
      if (key === 'rest') {
        const rest = parseRest(value)
        if (!rest) return fail(n, 'badRest')
        exercise.rest = rest
      } else if (key === 'tempo') {
        if (!TEMPO.test(value)) return fail(n, 'badTempo')
        exercise.tempo = value.replace(/\s+/g, '').toUpperCase()
      } else if (key === 'video') {
        if (!/^https?:\/\/\S+$/.test(value)) return fail(n, 'badVideo')
        exercise.video = value
      } else exercise.weight = value
      return
    }

    closeExercise()

    if (line.startsWith('## ')) {
      const m = SECTION.exec(line)
      const rounds = m?.[2] === undefined ? 1 : Number(m[2])
      if (!m || rounds < 1) {
        // Упражнения под испорченным заголовком всё равно разбираем — ради их собственных ошибок.
        section = { id: '?', rounds: 1, exercises: [] }
        return fail(n, 'badSection')
      }
      if (rounds > MAX_ROUNDS) {
        section = { id: '?', rounds: 1, exercises: [] }
        return fail(n, 'tooManyRounds')
      }
      section = { id: m[1]!.toUpperCase(), rounds, exercises: [] }
      const title = m[3]?.trim()
      if (title) section.title = title
      workout.sections.push(section)
      headers.set(section, n)
      return
    }

    if (/^#\s/.test(line)) {
      if (workout.title !== undefined || workout.sections.length) return fail(n, 'badTitle')
      workout.title = line.slice(2).trim()
      return
    }

    // Подготовка — свойство всей тренировки: до первого блока, без отступа.
    const prep = PREP.exec(line)
    if (prep) {
      if (workout.sections.length || section) return fail(n, 'badPrep')
      if (workout.prep !== undefined) return fail(n, 'duplicate')
      const sec = parseTime(prep[1]!.trim())
      if (sec === null) return fail(n, 'badPrep')
      workout.prep = sec
      return
    }

    const item = ITEM.exec(line)
    if (!item) return fail(n, 'unexpected')
    broken = true
    if (!section) return fail(n, 'noSection')
    filled.add(section)
    const parsed = parseExercise(item[1]!)
    if (typeof parsed === 'string') return fail(n, parsed)
    broken = false
    exercise = parsed
    section.exercises.push(exercise)
  })
  closeExercise()

  for (const [s, n] of headers) if (!filled.has(s)) fail(n, 'emptySection')
  if (!workout.sections.length && !errors.length) fail(0, 'empty')
  if (errors.length) return { ok: false, errors: errors.sort((a, b) => a.line - b.line) }
  return { ok: true, workout }
}

/** «<объём>[/side|/arm|/leg] [alt] <название>» — упражнение или код ошибки. */
function parseExercise(body: string): Exercise | ParseErrorCode {
  const [head = '', ...rest] = body.split(/\s+/)
  const v = VOLUME.exec(head)
  if (!v) return 'badVolume'
  let volume: Volume
  if (v[1]!.includes(':')) {
    const sec = parseTime(v[1]!)
    if (!sec) return 'badVolume'
    volume = { sec }
  } else {
    const reps = Number(v[1])
    if (!reps) return 'badVolume'
    volume = { reps }
  }
  let sides: Sides = v[2] ? 'each' : 'none'
  // «alt» — модификатор, только если после него есть название.
  if (rest[0]?.toLowerCase() === 'alt' && rest.length > 1) {
    if (sides === 'each') return 'sideAndAlt'
    sides = 'alt'
    rest.shift()
  }
  const name = rest.join(' ')
  if (!name) return 'noName'
  const e: Exercise = { name, volume, sides, rest: { t: 'none' } }
  if (v[2]) e.limb = v[2].toLowerCase() as Limb
  return e
}

function parseRest(value: string): Rest | null {
  if (value.toLowerCase() === 'free') return { t: 'free' }
  const [a = '', b, ...extra] = value.split(/\s*-\s*/)
  if (extra.length) return null
  const min = parseTime(a)
  if (min === null) return null
  if (b === undefined) return min ? { t: 'fixed', sec: min } : { t: 'none' }
  const max = parseTime(b)
  if (max === null || max < min || !max) return null
  return max === min ? { t: 'fixed', sec: max } : { t: 'range', min, max }
}
