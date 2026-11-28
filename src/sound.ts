let ac: AudioContext | null = null
let enabled = true

export function setSoundEnabled(on: boolean) {
  enabled = on
}

/** Создать/разбудить AudioContext — только внутри обработчика жеста пользователя. */
export function ensureAudio() {
  if (!ac) {
    try {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext
      ac = new Ctx()
    } catch {
      return
    }
  }
  if (ac.state === 'suspended') void ac.resume()
}

function tone(freq: number, dur: number, delay = 0, vol = 0.4, type: OscillatorType = 'square') {
  if (!enabled || !ac) return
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
