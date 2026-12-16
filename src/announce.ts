import type { Block, Step } from './workout'

/**
 * Фразы голоса для тренировки по тексту: в начале упражнения — что делать («Squats, 15 reps»),
 * в начале отдыха — что дальше («Rest. Next: Squats»).
 *
 * Язык фразы — по названию упражнения: кириллица — русский (с і, ї, є, ґ — украинский),
 * иначе английский. Название читает голос этого языка, и слова вокруг — на нём же.
 */
export type SpeechLang = 'en' | 'ru' | 'uk'
export type Phrase = { text: string; lang: SpeechLang }

type Forms = Partial<Record<Intl.LDMLPluralRule, string>> & { other: string }

type Words = {
  rest: string
  next: string
  reps: Forms
  sec: Forms
  min: Forms
  /** Числа, которые движок прочтёт в неверном роде: «1 минута» — «один минута». */
  fem?: Record<number, string>
  left: string
  right: string
  limbs: Record<'side' | 'arm' | 'leg', string>
  alt: string
}

const WORDS: Record<SpeechLang, Words> = {
  en: {
    rest: 'Rest',
    next: 'Next',
    reps: { one: 'rep', other: 'reps' },
    sec: { one: 'second', other: 'seconds' },
    min: { one: 'minute', other: 'minutes' },
    left: 'left',
    right: 'right',
    limbs: { side: 'side', arm: 'arm', leg: 'leg' },
    alt: 'alternating',
  },
  ru: {
    rest: 'Отдых',
    next: 'Дальше',
    reps: { one: 'повторение', few: 'повторения', many: 'повторений', other: 'повторения' },
    sec: { one: 'секунда', few: 'секунды', many: 'секунд', other: 'секунды' },
    min: { one: 'минута', few: 'минуты', many: 'минут', other: 'минуты' },
    fem: { 1: 'одна', 2: 'две' },
    left: 'левая',
    right: 'правая',
    limbs: { side: 'сторона', arm: 'рука', leg: 'нога' },
    alt: 'попеременно',
  },
  uk: {
    rest: 'Відпочинок',
    next: 'Далі',
    reps: { one: 'повторення', few: 'повторення', many: 'повторень', other: 'повторення' },
    sec: { one: 'секунда', few: 'секунди', many: 'секунд', other: 'секунди' },
    min: { one: 'хвилина', few: 'хвилини', many: 'хвилин', other: 'хвилини' },
    fem: { 1: 'одна', 2: 'дві' },
    left: 'ліва',
    right: 'права',
    limbs: { side: 'сторона', arm: 'рука', leg: 'нога' },
    alt: 'почергово',
  },
}

export function speechLang(name: string): SpeechLang {
  if (/[іїєґ]/i.test(name)) return 'uk'
  return /[а-яё]/i.test(name) ? 'ru' : 'en'
}

function count(lang: SpeechLang, n: number, forms: Forms, fem = false) {
  const w = WORDS[lang]
  const num = (fem && w.fem?.[n]) || String(n)
  return `${num} ${forms[new Intl.PluralRules(lang).select(n)] ?? forms.other}`
}

/** Объём: «15 reps», «40 seconds», «1 minute 30 seconds». */
function volume(lang: SpeechLang, ex: Step) {
  const w = WORDS[lang]
  if ('reps' in ex.volume) return count(lang, ex.volume.reps, w.reps)
  const m = Math.floor(ex.volume.sec / 60)
  const s = ex.volume.sec % 60
  return [m && count(lang, m, w.min, true), (s || !m) && count(lang, s, w.sec, true)].filter(Boolean).join(' ')
}

function side(lang: SpeechLang, ex: Step, s: 'L' | 'R') {
  const w = WORDS[lang]
  return `${s === 'L' ? w.left : w.right} ${w.limbs[ex.limb ?? 'side']}`
}

/** Начало упражнения: название, объём и сторона. Вторая сторона — тот же подход, только «right side». */
function exercisePhrase(ex: Step): Phrase {
  const lang = speechLang(ex.name)
  if (ex.side === 'R') return { text: side(lang, ex, 'R'), lang }
  const parts = [ex.name, volume(lang, ex)]
  if (ex.side === 'L') parts.push(side(lang, ex, 'L'))
  else if (ex.side === 'alt') parts.push(WORDS[lang].alt)
  return { text: parts.join(', '), lang }
}

/**
 * Что сказать в начале блока i. null — у тренировки нет упражнений (интервалы, секундомер):
 * там голос говорит прежние «Work» и «Rest».
 */
export function blockPhrase(blocks: Block[], i: number): Phrase | null {
  const b = blocks[i]
  if (!b) return null
  if (b.ex) return exercisePhrase(b.ex)
  const next = blocks.slice(i + 1).find(x => x.ex)?.ex
  if (!next) return null
  const lang = speechLang(next.name)
  const w = WORDS[lang]
  // Подготовка — тот же отдых перед первым упражнением, но «Отдых» в начале тренировки звучит странно.
  const text = b.t === 'prep' ? `${w.next}: ${next.name}` : `${w.rest}. ${w.next}: ${next.name}`
  return { text, lang }
}
