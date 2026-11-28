import { useEffect, useLayoutEffect, useReducer, useRef, useState } from 'react'
import { CloseIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, SoundIcon } from '../icons'
import { changeBeep, countBeep, ensureAudio, useAudioStatus } from '../sound'
import { WorkoutTimer } from '../timer'
import { acquireWakeLock, useWakeLock } from '../wakeLock'
import { NAMES, blockMeta, fmt, type Block, type Settings } from '../workout'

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

const GAP = 8
const NEXT = 96
const LATER = 46
const MAX_LATER = 3

type Slot = 'cur' | 'next' | 'later' | 'gone'

export function Run({ settings, timer, soundOn, onToggleSound, onChange, onFinish, onExit }: Props) {
  const blocks = timer.blocks
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const ribbonRef = useRef<HTMLDivElement>(null)
  const fillRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)
  const lastBeep = useRef<number | null>(null)
  const shown = useRef('')
  const finishRef = useRef(onFinish)
  useEffect(() => {
    finishRef.current = onFinish
  })

  const wake = useWakeLock()
  const audio = useAudioStatus()

  // Высота ленты задаёт высоту текущего блока.
  useLayoutEffect(() => {
    const el = ribbonRef.current!
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    setHeight(el.clientHeight)
    return () => ro.disconnect()
  }, [])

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
      if (fillRef.current) fillRef.current.style.transform = `scaleY(${timer.progress(Date.now())})`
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

  const now = Date.now()
  const idx = timer.idx
  const cur = timer.current
  const sec = Math.ceil(timer.remaining(now) / 1000)
  const hasNext = idx + 1 < blocks.length
  const later = Math.max(0, Math.min(MAX_LATER, blocks.length - idx - 2))
  const curHeight = height - (hasNext ? NEXT + GAP : 0) - later * (LATER + GAP)
  const lastVisible = idx + (hasNext ? 1 : 0) + later

  // Держим в DOM небольшое окно вокруг текущего блока: соседи с нулевой высотой
  // нужны, чтобы появление/уход блока шли через CSS-переход высоты.
  const from = Math.max(0, idx - 1)
  const to = Math.min(blocks.length - 1, idx + MAX_LATER + 2)
  const visible: { b: Block; i: number; slot: Slot; h: number }[] = []
  for (let i = from; i <= to; i++) {
    const slot: Slot =
      i === idx ? 'cur' : i === idx + 1 ? 'next' : i > idx + 1 && i <= idx + 1 + later ? 'later' : 'gone'
    const h = { cur: curHeight, next: NEXT, later: LATER, gone: 0 }[slot]
    visible.push({ b: blocks[i]!, i, slot, h })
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
      <header className="runbar">
        <CloseButton onConfirm={onExit} />
        <div className="remain">
          <small>Осталось</small>
          <span>{fmt(timer.totalRemaining(now))}</span>
        </div>
        <button
          className="iconbtn"
          aria-label={soundOn ? 'Выключить звук' : 'Включить звук'}
          onClick={() => {
            ensureAudio()
            onToggleSound()
          }}
        >
          <SoundIcon on={soundOn} />
        </button>
      </header>

      <div id="ribbon" ref={ribbonRef} className={timer.paused ? 'paused' : undefined}>
        <div className="pausebadge">Пауза</div>
        <div className="hints" role="status">
          {soundOn && audio === 'locked' && <div className="hint">Звук выключен системой — коснитесь экрана</div>}
          {(wake === 'failed' || wake === 'unsupported') && (
            <div className="hint">
              {wake === 'failed' ? 'Экран может погаснуть — коснитесь экрана' : 'Экран может погаснуть'}
            </div>
          )}
        </div>
        {visible.map(({ b, i, slot, h }) => {
          const isCur = slot === 'cur'
          const beat = isCur && !timer.paused && sec >= 1 && sec <= 3
          return (
            <div
              key={i}
              className={`blk t-${b.t} ${slot}`}
              style={{ height: Math.max(0, h), marginBottom: h && i !== lastVisible ? GAP : 0 }}
            >
              <div
                className="fill"
                ref={isCur ? fillRef : undefined}
                style={{ transform: `scaleY(${isCur ? timer.progress(now) : i < idx ? 1 : 0})` }}
              />
              {beat && <div className="flash" key={sec} />}
              <div className="tag">Далее</div>
              <div className="lbl">{NAMES[b.t]}</div>
              <div className={'time' + (beat ? ' beat' : '')} key={isCur ? sec : 'time'}>
                {fmt(isCur ? sec : b.d)}
              </div>
              <div className="meta">{blockMeta(b, settings)}</div>
              <div className="dur">{fmt(b.d)}</div>
            </div>
          )
        })}
      </div>

      <footer className="controls">
        <div className="stat">
          <small>Раунд</small>
          <span id="roundStat">
            {cur.r}/{settings.rounds}
          </span>
        </div>
        <div className="mid">
          <button className="ctrl" aria-label="Предыдущий блок" onClick={prev}>
            <PrevIcon />
          </button>
          <button className="ctrl big" aria-label={timer.paused ? 'Продолжить' : 'Пауза'} onClick={togglePause}>
            {timer.paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button className="ctrl" aria-label="Следующий блок" onClick={next}>
            <NextIcon />
          </button>
        </div>
        <div className="stat">
          <small>Цикл</small>
          <span id="cycleStat">
            {cur.c}/{settings.cycles}
          </span>
        </div>
      </footer>
    </section>
  )
}

/** Выход в два нажатия: первое взводит кнопку на 2,5 секунды. */
function CloseButton({ onConfirm }: { onConfirm: () => void }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 2500)
    return () => clearTimeout(t)
  }, [armed])

  return (
    <button
      className={'iconbtn' + (armed ? ' confirm' : '')}
      aria-label="Завершить тренировку"
      onClick={() => (armed ? onConfirm() : setArmed(true))}
    >
      {armed ? 'Завершить?' : <CloseIcon />}
    </button>
  )
}
