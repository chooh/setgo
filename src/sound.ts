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
 * Режим звука выбирает аудиосессию iOS (navigator.audioSession, iOS 17+):
 * - ambient — сигналы смешиваются с музыкой других приложений (Spotify и т. п.),
 *   но в беззвучном режиме их не слышно;
 * - playback — слышно и в беззвучном режиме, но музыка других приложений останавливается.
 * Совместить «слышно в беззвучном» и «не прерывать музыку» веб-приложению на iOS нельзя.
 */
export type SoundMode = 'off' | 'ambient' | 'playback'

let ac: AudioContext | null = null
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

/** Создать/разбудить AudioContext. Надёжно работает только внутри обработчика жеста. */
export function ensureAudio() {
  const Ctx = audioCtor()
  if (!Ctx) return
  if (!ac || ac.state === 'closed') {
    try {
      ac = new Ctx()
    } catch {
      return
    }
    ac.onstatechange = notify
    notify()
  }
  if (ac.state === 'running') return
  const ctx = ac
  ctx.resume().catch(() => {
    // Не просыпается — в следующий раз создадим новый.
    if (ac === ctx) {
      ac = null
      void ctx.close().catch(() => {})
      notify()
    }
  })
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

function audioStatus(): AudioStatus {
  if (!audioCtor()) return 'unsupported'
  return ac?.state === 'running' ? 'running' : 'locked'
}

export function useAudioStatus(): AudioStatus {
  return useSyncExternalStore(l => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, audioStatus)
}

// Любое касание — шанс разбудить звук; touchend и click iOS считает жестом.
for (const type of ['touchend', 'click'] as const) {
  document.addEventListener(type, ensureAudio, { capture: true, passive: true })
}
// После возврата в приложение Safari иногда разрешает resume() и без жеста — пробуем.
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && ac && ac.state !== 'running') void ac.resume().catch(() => {})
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
