import { useEffect, useReducer, useRef } from 'react'
import { changeBeep, countBeep, ensureAudio, useAudioStatus } from '../sound'
import { WorkoutTimer } from '../timer'
import { acquireWakeLock, useWakeLock } from '../wakeLock'
import type { Settings } from '../workout'
import { RunBoard } from './RunBoard'
import type { RunView } from './runView'

type Props = {
  settings: Settings
  timer: WorkoutTimer
  soundOn: boolean
  onToggleSound: () => void
  /** Пауза или переход между блоками — состояние таймера нужно сохранить. */
  onChange: () => void
  onFinish: (total: number) => void
  onExit: () => void
}

/**
 * Экран тренировки: таймер, звуковые сигналы, клавиатура и обработчики.
 * Рисует табло RunBoard — одно для обеих ориентаций, различаются только стили.
 */
export function Run({ settings, timer, soundOn, onToggleSound, onChange, onFinish, onExit }: Props) {
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const fillRef = useRef<HTMLDivElement>(null)
  const lastBeep = useRef<number | null>(null)
  const shown = useRef('')
  const finishRef = useRef(onFinish)
  useEffect(() => {
    finishRef.current = onFinish
  })

  const wake = useWakeLock()
  const audio = useAudioStatus()

  // Перерисовываем React только когда меняется видимое: блок, секунда, пауза.
  const sync = (now: number) => {
    const key = `${timer.idx}:${Math.ceil(timer.remaining(now) / 1000)}:${timer.paused}`
    if (key !== shown.current) {
      shown.current = key
      rerender()
    }
  }

  useEffect(() => {
    const tick = () => {
      if (timer.paused) return
      const now = Date.now()
      const { finished, changed } = timer.advance(now)
      if (finished) {
        clearInterval(interval)
        cancelAnimationFrame(raf)
        finishRef.current(timer.total)
        return
      }
      if (changed) {
        changeBeep()
        lastBeep.current = null
      }
      const sec = Math.ceil(timer.remaining(now) / 1000)
      if (sec >= 1 && sec <= 3 && sec !== lastBeep.current) {
        lastBeep.current = sec
        countBeep()
      }
      sync(now)
    }
    let raf = 0
    const draw = () => {
      // Заполнение текущего блока: сверху вниз в портретной ориентации, слева направо в альбомной (см. --progress в стилях).
      fillRef.current?.style.setProperty('--progress', String(timer.progress(Date.now())))
      raf = requestAnimationFrame(draw)
    }
    const interval = setInterval(tick, 50)
    raf = requestAnimationFrame(draw)
    return () => {
      clearInterval(interval)
      cancelAnimationFrame(raf)
    }
  }, [timer])

  const togglePause = () => {
    timer.togglePause(Date.now())
    onChange()
    sync(Date.now())
  }
  const next = () => {
    if (!timer.jump(timer.idx + 1, Date.now())) return finishRef.current(timer.total)
    lastBeep.current = null
    onChange()
    sync(Date.now())
  }
  const prev = () => {
    timer.back(Date.now())
    lastBeep.current = null
    onChange()
    sync(Date.now())
  }

  const actions = useRef({ togglePause, next, prev })
  useEffect(() => {
    actions.current = { togglePause, next, prev }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        actions.current.togglePause()
      } else if (e.code === 'ArrowRight') actions.current.next()
      else if (e.code === 'ArrowLeft') actions.current.prev()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  const toggleSound = () => {
    ensureAudio()
    onToggleSound()
  }
  const now = Date.now()
  const view: RunView = {
    settings,
    blocks: timer.blocks,
    idx: timer.idx,
    sec: Math.ceil(timer.remaining(now) / 1000),
    remaining: timer.totalRemaining(now),
    progress: timer.progress(now),
    paused: timer.paused,
    soundOn,
    hints: (
      <div className="hints" role="status">
        {soundOn && audio === 'locked' && <div className="hint">Звук выключен системой — коснитесь экрана</div>}
        {(wake === 'failed' || wake === 'unsupported') && (
          <div className="hint">
            {wake === 'failed' ? 'Экран может погаснуть — коснитесь экрана' : 'Экран может погаснуть'}
          </div>
        )}
      </div>
    ),
    fillRef,
    onExit,
    onPrev: prev,
    onNext: next,
    onPause: togglePause,
    onToggleSound: toggleSound,
  }

  return (
    <section
      className="screen"
      id="run"
      aria-label="Тренировка"
      // Любое касание — жест пользователя: им можно включить звук и запрет гаснуть экрану,
      // если приложение перезапустилось посреди тренировки или система отпустила запрет.
      onClickCapture={() => {
        ensureAudio()
        acquireWakeLock()
      }}
    >
      <RunBoard {...view} />
    </section>
  )
}
