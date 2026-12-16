import { useSyncExternalStore } from 'react'
import type { Phrase, SpeechLang } from './announce'
import type { BlockType } from './workout'

/**
 * Сигналы через Web Audio.
 *
 * На iOS AudioContext можно запустить только из жеста пользователя, а система
 * может в любой момент его остановить: приложение ушло в фон, заблокирован экран,
 * звонок. Safari тогда переводит его в нестандартное состояние 'interrupted'
 * (не 'suspended'), и без явного resume() звук не возвращается до перезапуска.
 * Поэтому будим его при каждом касании и при возврате в приложение.
 *
 * Но разбудить удаётся не всегда: после ухода в другое приложение контекст бывает
 * «running» и при этом немым, а resume() у прерванного может не завершиться вовсе.
 * Распознать немой контекст нельзя, поэтому после фона первый тап заменяет его новым.
 * Именно тап (click): свайп или прокрутку iOS жестом не считает, и новый контекст
 * остался бы немым до настоящего тапа.
 *
 * Звук выбирается двумя настройками. Что звучит: ничего, писк или голос. И аудиосессия iOS
 * (navigator.audioSession, iOS 17+):
 * - ambient — сигналы смешиваются с музыкой других приложений (Spotify и т. п.),
 *   но в беззвучном режиме их не слышно;
 * - playback — слышно и в беззвучном режиме, но музыка других приложений останавливается.
 * Совместить «слышно в беззвучном» и «не прерывать музыку» веб-приложению на iOS нельзя.
 */
export type SoundKind = 'off' | 'beep' | 'voice'
export type SoundSession = 'ambient' | 'playback'

let ac: AudioContext | null = null
/** Приложение уходило в фон — контекст мог онеметь, первый тап заменит его новым. */
let stale = false
/**
 * Контекст, заменивший рабочий и ещё не проснувшийся. Пока он просыпается, статус —
 * «работает»: иначе мелькнёт подсказка «звук выключен» и тап уйдёт на её починку, а не в паузу.
 */
let renewing: AudioContext | null = null
let kind: SoundKind = 'beep'
let session: SoundSession = 'ambient'
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(l => l())

export type AudioStatus = 'running' | 'locked' | 'unsupported'

function audioCtor(): typeof AudioContext | undefined {
  return window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
}

function audioSession() {
  return (navigator as Navigator & { audioSession?: { type: string } }).audioSession
}

/**
 * Можно ли выбирать между ambient и playback. Без аудиосессии (Android, десктоп)
 * оба режима звучат одинаково — через громкость медиа, — и выбор только путает.
 */
export function hasAudioSession() {
  return !!audioSession()
}

export function setSoundKind(k: SoundKind) {
  kind = k
  applySession()
}

export function setSoundSession(s: SoundSession) {
  session = s
  applySession()
}

function applySession() {
  // «Без звука» — тоже ambient: не держать сессию, которая прерывает чужую музыку.
  const as = audioSession()
  try {
    if (as) as.type = kind === 'off' ? 'ambient' : session
  } catch {
    /* не поддерживается */
  }
}

function createContext(Ctx: typeof AudioContext) {
  try {
    const ctx = new Ctx()
    ctx.onstatechange = () => {
      // Проснулся или прервался — дальше статус честный.
      if (renewing === ctx) renewing = null
      // Контекст снова свой — дальше его состояние и есть состояние звука.
      if (ctx.state === 'running') speechOwns = false
      notify()
    }
    return ctx
  } catch {
    return null
  }
}

/** Забыть контекст: следующий жест создаст новый. */
function drop(ctx: AudioContext) {
  if (ac !== ctx) return
  ac = null
  if (renewing === ctx) renewing = null
  void ctx.close().catch(() => {})
  notify()
}

/** Заменить контекст новым. Сначала создаём: если не выйдет, останется старый. */
function renew(Ctx: typeof AudioContext, old: AudioContext) {
  const ctx = createContext(Ctx)
  if (!ctx) return
  stale = false
  ac = ctx
  renewing = old.state === 'running' ? ctx : null
  void old.close().catch(() => {})
  notify()
}

/** tap — жест точно засчитан браузером (click): можно заменить онемевший после фона контекст. */
function wake(tap: boolean) {
  // Пустая фраза забирает у сигналов аудиосессию iOS — будим речь, только если звучит голос.
  if (tap && kind === 'voice') wakeSpeech()
  const Ctx = audioCtor()
  if (!Ctx) return
  if (tap && stale) {
    if (ac && ac.state !== 'closed') renew(Ctx, ac)
    else stale = false
  }
  if (!ac || ac.state === 'closed') {
    ac = createContext(Ctx)
    if (!ac) return
    notify()
  }
  // Звук у речи: проснувшись посреди фразы, контекст её подвесит. Разбудит tone().
  if (ac.state === 'running' || speechOwns) return
  const ctx = ac
  // Не просыпается — в следующий раз создадим новый.
  ctx.resume().catch(() => drop(ctx))
  // Старый приём для iOS: проиграть пустой буфер прямо в жесте — это «отпирает» вывод звука.
  try {
    const src = ctx.createBufferSource()
    src.buffer = ctx.createBuffer(1, 1, ctx.sampleRate)
    src.connect(ctx.destination)
    src.start(0)
  } catch {
    /* не критично */
  }
}

/** Создать/разбудить AudioContext. Надёжно работает только внутри обработчика тапа (click). */
export function ensureAudio() {
  wake(true)
}

function audioStatus(): AudioStatus {
  if (!audioCtor()) return 'unsupported'
  return ac && (ac.state === 'running' || ac === renewing || speechOwns) ? 'running' : 'locked'
}

export function useAudioStatus(): AudioStatus {
  return useSyncExternalStore(l => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, audioStatus)
}

// Любое касание — шанс разбудить звук; touchend и click iOS считает жестом.
// Но заменяет контекст только click: touchend бывает и в конце свайпа.
document.addEventListener('touchend', () => wake(false), { capture: true, passive: true })
document.addEventListener('click', () => wake(true), { capture: true, passive: true })
// После возврата в приложение Safari иногда разрешает resume() и без жеста — пробуем.
// А на первом тапе всё равно заменим контекст: он мог остаться «running», но немым.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') {
    stale = true
    speechAwake = false
    speechOwns = false
  }
  else if (ac && ac.state !== 'running') void ac.resume().catch(() => {})
})

/**
 * Голос через Web Speech API: системный голос языка фразы (обычно английский), ничего не скачивается.
 * Как и AudioContext, на iOS речь заработает, только если первую фразу сказать в жесте
 * пользователя, — поэтому на тапе говорим пустую фразу. После фона — снова.
 *
 * На iOS речь забирает аудиосессию, и AudioContext прерывается. Будить его сразу нельзя:
 * если он проснётся посреди фразы, речь зависнет — без onend, и вся очередь за ней
 * замолчит. Поэтому, пока звук у речи (speechOwns), контекст не трогаем и подсказку
 * «звук выключен» не показываем; будит его только сигнал, которому он нужен (tone).
 */
const synth = typeof speechSynthesis === 'undefined' ? null : speechSynthesis
let speechAwake = false
/** Голоса по языкам фраз; null — своего нет, выберет движок по lang. */
let voices: Partial<Record<SpeechLang, SpeechSynthesisVoice | null>> = {}
/** Несказанные фразы: Safari теряет onend у фраз, на которые нет ссылок. */
const queued = new Set<SpeechSynthesisUtterance>()
/** Звук у речи: фраза началась, а контекст с тех пор не просыпался. */
let speechOwns = false
/** Последнее движение очереди (speak в пустую, start, end) — чтобы заметить, что она зависла. */
let lastProgress = 0

const LOCALES: Record<SpeechLang, string> = { en: 'en-US', ru: 'ru-RU', uk: 'uk-UA' }

function voiceFor(lang: SpeechLang) {
  if (lang in voices) return voices[lang]!
  const vs = (synth?.getVoices() ?? []).filter(v => v.lang.toLowerCase().startsWith(lang))
  const locale = LOCALES[lang].toLowerCase()
  const local = vs.filter(v => v.localService)
  const v = local.find(v => v.lang.toLowerCase() === locale) ?? local[0] ?? vs[0] ?? null
  // Список голосов приходит не сразу: пока он пуст, не запоминаем.
  if (vs.length) voices[lang] = v
  return v
}
synth?.addEventListener?.('voiceschanged', () => (voices = {}))

function utter(text: string, lang: SpeechLang = 'en') {
  const u = new SpeechSynthesisUtterance(text)
  const voice = voiceFor(lang)
  if (voice) u.voice = voice
  u.lang = voice?.lang ?? LOCALES[lang]
  u.rate = 1.1
  u.onstart = () => {
    lastProgress = Date.now()
    if (!speechOwns) {
      speechOwns = true
      notify()
    }
  }
  const done = () => {
    lastProgress = Date.now()
    queued.delete(u)
  }
  u.onend = done
  u.onerror = done
  return u
}

/**
 * WebKit — Safari и любой браузер на iOS. Он теряет фразу, сказанную сразу после cancel(),
 * поэтому там предыдущую не обрываем: на iOS слово укладывается в секунду.
 * А на Android движок дописывает к слову тишину — «3» длится больше секунды, — и без
 * обрыва очередь копится: голос всё сильнее отстаёт от табло. Там обрываем.
 */
const ua = typeof navigator === 'undefined' ? '' : navigator.userAgent
const webkit = /iP(hone|ad|od)/.test(ua) || (/Safari\//.test(ua) && !/Chrome|Chromium|Android/.test(ua))

/**
 * Сказать фразу: в WebKit — в очередь за предыдущей, в остальных — оборвав её.
 * cut — оборвать и в WebKit: человек сам листает блоки, недосказанное уже не к месту.
 * Если очередь не двигается дольше 2,5 с — она зависла: сбрасываем и говорим чуть позже.
 * Чуть позже — и в WebKit после обрыва: фразу сразу после cancel() он теряет.
 */
function speak(u: SpeechSynthesisUtterance, cut = false) {
  const s = synth!
  const now = Date.now()
  const stuck = queued.size > 0 && now - lastProgress > 2500
  const interrupt = (cut || !webkit) && queued.size > 0
  if (!queued.size) lastProgress = now
  if (stuck || interrupt) {
    s.cancel()
    queued.clear()
    lastProgress = now
  }
  queued.add(u)
  // Пока ждали, фразу могли сбросить следующим обрывом — тогда она уже не нужна.
  if (stuck || (interrupt && webkit)) setTimeout(() => queued.has(u) && s.speak(u), 100)
  else s.speak(u)
}

function wakeSpeech() {
  if (!synth || speechAwake) return
  speechAwake = true
  try {
    const u = utter('')
    u.volume = 0
    speak(u)
  } catch {
    /* не поддерживается */
  }
}

/** Сказать фразу после предыдущей. false — речи нет, нужен обычный сигнал. */
function say(text: string, lang?: SpeechLang, cut = false): boolean {
  if (!synth) return false
  try {
    speak(utter(text, lang), cut)
    return true
  } catch {
    return false
  }
}

function tone(freq: number, dur: number, delay = 0, vol = 0.4, type: OscillatorType = 'square') {
  if (kind === 'off' || !ac) return
  // После речи контекст спит — будим: сигнал прозвучит, как только проснётся.
  if (ac.state !== 'running' && ac.state !== 'closed') void ac.resume().catch(() => {})
  const t = ac.currentTime + delay
  const o = ac.createOscillator()
  const g = ac.createGain()
  o.type = type
  o.frequency.value = freq
  g.gain.setValueAtTime(0.0001, t)
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01)
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur)
  o.connect(g)
  g.connect(ac.destination)
  o.start(t)
  o.stop(t + dur + 0.03)
}

function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern)
  } catch {
    /* не поддерживается */
  }
}

/** Образец при выборе звука — сразу слышно, работает ли он: короткий сигнал или «Work». */
export function testSound() {
  if (kind === 'voice' && say('Work')) return
  tone(1320, 0.12, 0, 0.35)
}

export function countBeep() {
  tone(880, 0.16)
  vibrate(70)
}

export function changeBeep() {
  tone(1320, 0.55, 0, 0.45)
  vibrate(250)
}

/**
 * Разогреть речь за 2 секунды до отсчёта: после тишины iOS съедает начало первой фразы,
 * а беззвучное «Ready» на iOS длится до полутора секунд — «3» не должна его ждать.
 * Беззвучно — громкость 0. Если в очереди уже есть фраза, речь и так тёплая, а разогрев
 * на Android оборвал бы её: в блоке короче 5 секунд он совпадает с «Rest» или «Work».
 * Смотрим на свою очередь, а не на speaking — на iOS он врёт.
 */
export function warmVoice() {
  if (kind !== 'voice' || !synth || queued.size) return
  try {
    const u = utter('Ready')
    u.volume = 0
    speak(u)
  } catch {
    /* не поддерживается */
  }
}

/** Отсчёт голосом: «3», «2», «1». Без голоса или без речи — обычный сигнал. */
export function countVoice(sec: number) {
  if (kind !== 'voice' || !say(String(sec))) return countBeep()
  vibrate(70)
}

/**
 * Начало блока голосом: фраза тренировки по тексту («Squats, 15 reps»), иначе «Work» или «Rest».
 * Писк здесь не нужен — он заглушил бы слово.
 * Без голоса, без речи и на блоках без названия (подготовка интервалов) — обычный сигнал.
 */
export function changeVoice(t: BlockType, phrase?: Phrase | null) {
  const word = t === 'work' ? 'Work' : t === 'rest' || t === 'long' ? 'Rest' : null
  const p = phrase ?? (word ? { text: word, lang: 'en' as const } : null)
  if (kind !== 'voice' || !p || !say(p.text, p.lang)) return changeBeep()
  vibrate(250)
}

/**
 * Фраза о блоке, на который человек перешёл сам (старт, «Готово», свайп) — только голосом:
 * сигнал при ручном переходе не нужен, а недосказанное о прошлом блоке обрывается.
 */
export function announce(phrase: Phrase | null) {
  if (kind === 'voice' && phrase) say(phrase.text, phrase.lang, true)
}

export function finishBeep() {
  ;[784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.35, i * 0.14, 0.4, 'triangle'))
  vibrate([150, 80, 150, 80, 300])
}
