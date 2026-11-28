import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { Clock } from '../Clock'
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, SoundIcon } from '../icons'
import { NAMES, blockMeta, fmt, type Block } from '../workout'
import { CloseButton } from './CloseButton'
import { isBeat, type RunView } from './runView'

const GAP = 8
const NEXT = 96
const LATER = 46
const MAX_LATER = 3

type Slot = 'cur' | 'next' | 'later' | 'gone'

/**
 * Экран тренировки в портретной ориентации: лента блоков — текущий во всю высоту,
 * под ним следующий и ещё несколько; снизу раунд, назад / пауза / вперёд и цикл.
 */
export function RunPortrait(v: RunView) {
  const { blocks, idx, sec, settings } = v
  const cur = blocks[idx]!
  const ribbonRef = useRef<HTMLDivElement>(null)
  const [height, setHeight] = useState(0)

  // Высота ленты задаёт высоту текущего блока.
  useLayoutEffect(() => {
    const el = ribbonRef.current!
    const ro = new ResizeObserver(() => setHeight(el.clientHeight))
    ro.observe(el)
    setHeight(el.clientHeight)
    return () => ro.disconnect()
  }, [])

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
    <>
      <header className="runbar">
        <CloseButton onConfirm={v.onExit} />
        <div className="remain">
          <small>Осталось</small>
          <Clock seconds={v.remaining} />
        </div>
        <button className="iconbtn" aria-label={v.soundOn ? 'Выключить звук' : 'Включить звук'} onClick={v.onToggleSound}>
          <SoundIcon on={v.soundOn} />
        </button>
      </header>

      <div id="ribbon" ref={ribbonRef} className={v.paused ? 'paused' : undefined}>
        <div className="pausebadge">Пауза</div>
        {v.hints}
        {visible.map(({ b, i, slot, h }) => {
          const isCur = slot === 'cur'
          const beat = isCur && isBeat(v)
          return (
            <div
              key={i}
              className={`blk t-${b.t} ${slot}`}
              style={{ height: Math.max(0, h), marginBottom: h && i !== lastVisible ? GAP : 0 }}
            >
              <div
                className="fill"
                ref={isCur ? v.fillRef : undefined}
                style={{ '--progress': isCur ? v.progress : i < idx ? 1 : 0 } as CSSProperties}
              />
              {beat && <div className="flash" key={sec} />}
              <div className="tag">Далее</div>
              <div className="lbl">{NAMES[b.t]}</div>
              <div className={'time' + (beat ? ' beat' : '')} key={isCur ? sec : 'time'}>
                {isCur ? <Clock seconds={sec} /> : fmt(b.d)}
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
          <button className="ctrl" aria-label="Предыдущий блок" onClick={v.onPrev}>
            <PrevIcon />
          </button>
          <button className="ctrl big" aria-label={v.paused ? 'Продолжить' : 'Пауза'} onClick={v.onPause}>
            {v.paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button className="ctrl" aria-label="Следующий блок" onClick={v.onNext}>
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
    </>
  )
}
