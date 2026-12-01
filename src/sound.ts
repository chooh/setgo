import { useSyncExternalStore } from 'react'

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
 * Режим звука выбирает аудиосессию iOS (navigator.audioSession, iOS 17+):
 * - ambient — сигналы смешиваются с музыкой других приложений (Spotify и т. п.),
 *   но в беззвучном режиме их не слышно;
 * - playback — слышно и в беззвучном режиме, но музыка других приложений останавливается.
 * Совместить «слышно в беззвучном» и «не прерывать музыку» веб-приложению на iOS нельзя.
 */
export type SoundMode = 'off' | 'ambient' | 'playback'

let ac: AudioContext | null = null
/** Приложение уходило в фон — контекст мог онеметь, первый тап заменит его новым. */
let stale = false
/**
 * Контекст, заменивший рабочий и ещё не проснувшийся. Пока он просыпается, статус —
 * «работает»: иначе мелькнёт подсказка «звук выключен» и тап уйдёт на её починку, а не в паузу.
 */
let renewing: AudioContext | null = null
let mode: SoundMode = 'ambient'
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

export function setSoundMode(m: SoundMode) {
  mode = m
  // «Без звука» — тоже ambient: не держать сессию, которая прерывает чужую музыку.
  const session = audioSession()
  try {
    if (session) session.type = m === 'playback' ? 'playback' : 'ambient'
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
  if (ac.state === 'running') return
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
  return ac && (ac.state === 'running' || ac === renewing) ? 'running' : 'locked'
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
  if (document.visibilityState === 'hidden') stale = true
  else if (ac && ac.state !== 'running') void ac.resume().catch(() => {})
})

function tone(freq: number, dur: number, delay = 0, vol = 0.4, type: OscillatorType = 'square') {
  if (mode === 'off' || !ac) return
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

/** Короткий сигнал при включении звука — сразу слышно, работает ли он. */
export function testBeep() {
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

export function finishBeep() {
  ;[784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.35, i * 0.14, 0.4, 'triangle'))
  vibrate([150, 80, 150, 80, 300])
}
