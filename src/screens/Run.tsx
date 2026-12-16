import { useEffect, useReducer, useRef } from 'react'
import { blockPhrase } from '../announce'
import { useT } from '../i18n'
import { announce, changeBeep, changeVoice, countVoice, ensureAudio, useAudioStatus, warmVoice } from '../sound'
import { WorkoutTimer, resultSeconds } from '../timer'
import { acquireWakeLock, useWakeLock } from '../wakeLock'
import { isResultBlock, type Settings } from '../workout'
import { useBlockFill } from './blockFill'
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
  const t = useT()
  const [, rerender] = useReducer((x: number) => x + 1, 0)
  const fill = useBlockFill(timer)
  const lastBeep = useRef<number | null>(null)
  /** Индекс отдыха диапазоном, где уже был сигнал «можно идти». */
  const goSignal = useRef(-1)
  const shown = useRef('')
  const finishRef = useRef(onFinish)
  useEffect(() => {
    finishRef.current = onFinish
  })
  // Интервал ниже держит finish из первого рендера — это корректно: timer и settings не меняются,
  // пока жив экран (App пересоздаёт его по key), а onFinish берётся из ref.
  const finish = () => finishRef.current(resultSeconds(timer, settings.mode, Date.now()))
  /** Что сказать голосом о текущем блоке: упражнение или что дальше. У интервалов — null. */
  const phrase = () => blockPhrase(timer.blocks, timer.idx)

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
        finish()
        return
      }
      if (changed) {
        changeVoice(timer.current.t, phrase())
        lastBeep.current = null
        fill.restart()
      }
      // Отдых диапазоном: с минимума можно идти — сигнал, как при смене блока. Только в первую
      // секунду после минимума: после перезапуска приложения посреди отдыха он был бы невпопад.
      const { min } = timer.current
      const el = timer.elapsed(now)
      if (min !== undefined && goSignal.current !== timer.idx && el >= min * 1000 && el < min * 1000 + 1000) {
        goSignal.current = timer.idx
        changeBeep()
      }
      // У блока, который ждёт кнопки, конца нет — и отсчёта к нему тоже.
      // За 2 секунды до отсчёта речь разогревается, иначе iOS съест первую цифру.
      const sec = Math.ceil(timer.untilSignal(now) / 1000)
      if (!timer.current.open && sec >= 1 && sec <= 5 && sec !== lastBeep.current) {
        lastBeep.current = sec
        if (sec === 5) warmVoice()
        else if (sec <= 3) countVoice(sec)
      }
      sync(now)
    }
    const interval = setInterval(tick, 50)
    return () => clearInterval(interval)
  }, [timer])

  const togglePause = () => {
    timer.togglePause(Date.now())
    fill.restart()
    onChange()
    sync(Date.now())
  }
  const next = () => {
    if (!timer.jump(timer.idx + 1, Date.now())) return finish()
    announce(phrase())
    lastBeep.current = null
    goSignal.current = -1
    fill.restart()
    onChange()
    sync(Date.now())
  }
  const prev = () => {
    timer.back(Date.now())
    announce(phrase())
    lastBeep.current = null
    goSignal.current = -1
    fill.restart()
    onChange()
    sync(Date.now())
  }

  // Стрелки — как свайпы, а не как кнопки: их тоже легко задеть случайно.
  const actions = useRef({ togglePause, swipeNext: next, swipePrev: prev })
  useEffect(() => {
    actions.current = { togglePause, swipeNext, swipePrev }
  })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault()
        actions.current.togglePause()
      } else if (e.code === 'ArrowRight') actions.current.swipeNext()
      else if (e.code === 'ArrowLeft') actions.current.swipePrev()
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // Подсказка просит коснуться экрана — такой тап по табло только включает звук и запрет
  // гаснуть экрану (onClickCapture ниже), паузу не ставит. Но один раз: если починить
  // не вышло (скажем, iOS в энергосбережении не даёт держать экран), следующий тап — пауза.
  // Снова первый тап проглатывается, только когда проблема хоть раз ушла.
  const tapToFix = (soundOn && audio === 'locked') || wake === 'failed'
  const fixed = !tapToFix && wake !== 'pending'
  const swallowTap = useRef(true)
  useEffect(() => {
    if (fixed) swallowTap.current = true
  }, [fixed])
  // В блоке, который ждёт кнопки (повторения, отдых «сколько нужно»), пауза ничего не меняет:
  // тап по табло — «Готово». На паузе тап только снимает её, пауза — кнопкой в шапке.
  const tap = () => {
    if (tapToFix && swallowTap.current) swallowTap.current = false
    else if (timer.current.open && !timer.paused) next()
    else togglePause()
  }
  // Кнопка «Готово» — дальше, даже с паузы: подход сделан.
  const done = () => {
    if (timer.paused) timer.togglePause(Date.now())
    next()
  }
  // Случайный взмах не должен завершать тренировку: в последнем блоке свайп (и стрелка)
  // вперёд ничего не делает, закончить можно кнопкой.
  const swipeNext = () => {
    if (timer.idx < timer.blocks.length - 1) next()
  }
  // Основной блок AMRAP и For Time — результат: свайп (и стрелка) назад обнулил бы его
  // (через 2 секунды «назад» — к началу блока). Начать заново можно кнопкой.
  const swipePrev = () => {
    if (!isResultBlock(settings.mode, timer.blocks, timer.idx)) prev()
  }

  const toggleSound = () => {
    ensureAudio()
    onToggleSound()
  }
  const now = Date.now()
  const { min } = timer.current
  const view: RunView = {
    settings,
    blocks: timer.blocks,
    idx: timer.idx,
    // До ближайшего сигнала: у отдыха диапазоном сначала до минимума — его видно, а не только слышно.
    // Не меньше нуля: блок, который ждёт кнопки, может идти и дольше своих 99:59.
    sec: Math.max(0, Math.ceil(timer.untilSignal(now) / 1000)),
    canGo: min !== undefined && timer.elapsed(now) >= min * 1000,
    remaining: timer.totalRemaining(now),
    paused: timer.paused,
    soundOn,
    hints: (
      <div className="hints" role="status">
        {soundOn && audio === 'locked' && <div className="hint">{t.soundLocked}</div>}
        {(wake === 'failed' || wake === 'unsupported') && (
          <div className="hint">
            {wake === 'failed' ? t.screenMayDimTap : t.screenMayDim}
          </div>
        )}
      </div>
    ),
    fillRef: fill.ref,
    onExit,
    onPrev: prev,
    onNext: next,
    onPause: togglePause,
    onTap: tap,
    onDone: done,
    onSwipeNext: swipeNext,
    onSwipePrev: swipePrev,
    onToggleSound: toggleSound,
  }

  return (
    <section
      className="screen"
      id="run"
      aria-label={t.run}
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
