import type { CSSProperties } from 'react'
import { Clock } from '../Clock'
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, SoundIcon } from '../icons'
import { NAMES, fmt } from '../workout'
import { CloseButton } from './CloseButton'
import { isBeat, type RunView } from './runView'

/**
 * Табло тренировки: весь экран — цвет текущего блока.
 * Шапка из трёх частей: [завершить, звук, осталось] [название блока] [назад, пауза, вперёд].
 * В центре огромный отсчёт с полосой прогресса, внизу раунд, следующий блок и цикл.
 * Разметка одна для обеих ориентаций, различаются только стили: в портретной название
 * блока строкой ниже кнопок, а «Осталось» переезжает из шапки вниз, между раундом и циклом.
 */
export function RunBoard(v: RunView) {
  const { settings, sec } = v
  const cur = v.blocks[v.idx]!
  const next = v.blocks[v.idx + 1]
  const beat = isBeat(v)

  return (
    <div className={'land' + (v.paused ? ' paused' : '')} data-t={cur.t}>
      {beat && <div className="flash" key={`f${sec}`} />}
      <div className="lhead">
        <div className="lleft">
          <CloseButton onConfirm={v.onExit} />
          <button className="lbtn" aria-label={v.soundOn ? 'Выключить звук' : 'Включить звук'} onClick={v.onToggleSound}>
            <SoundIcon on={v.soundOn} />
          </button>
          <div className="linfo">
            <span>Осталось</span>
            <Clock seconds={v.remaining} />
          </div>
        </div>
        <h1 className="llabel" style={{ '--chars': NAMES[cur.t].length } as CSSProperties}>
          {NAMES[cur.t]}
        </h1>
        <div className="lright">
          <button className="lbtn" aria-label="Предыдущий блок" onClick={v.onPrev}>
            <PrevIcon />
          </button>
          <button className="lbtn" aria-label={v.paused ? 'Продолжить' : 'Пауза'} onClick={v.onPause}>
            {v.paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button className="lbtn" aria-label="Следующий блок" onClick={v.onNext}>
            <NextIcon />
          </button>
        </div>
      </div>

      <div className="ltime">
        <div className="lfill" ref={v.fillRef} style={{ '--progress': v.progress } as CSSProperties} />
        <span className={beat ? 'beat' : undefined} key={sec}>
          <Clock seconds={sec} />
        </span>
        {v.hints}
      </div>

      <div className="lbar">
        <div className="lstat round" aria-label={`Раунд ${cur.r} из ${settings.rounds}`}>
          {cur.r}
          <small>/{settings.rounds}</small>
        </div>
        <div className="lup">Далее</div>
        <div className="lnext" data-t={next?.t ?? 'fin'}>
          {next ? `${NAMES[next.t]}: ${fmt(next.d)}` : 'Финиш'}
        </div>
        <div className="lremain">
          Осталось <Clock seconds={v.remaining} />
        </div>
        <div className="lstat cycle" aria-label={`Цикл ${cur.c} из ${settings.cycles}`}>
          {cur.c}
          <small>/{settings.cycles}</small>
        </div>
      </div>
    </div>
  )
}
