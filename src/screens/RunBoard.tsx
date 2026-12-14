import type { CSSProperties } from 'react'
import { Clock } from '../Clock'
import { NextIcon, PauseIcon, PlayIcon, PrevIcon, SoundIcon, StopIcon } from '../icons'
import { useT } from '../i18n'
import { fmt, isOpen, isResultBlock, knownRemaining, repsOf } from '../workout'
import { CloseButton } from './CloseButton'
import { useTapSwipe } from './gestures'
import { isBeat, type RunView } from './runView'

/**
 * Табло тренировки: весь экран — цвет текущего блока.
 * Шапка из трёх частей: [завершить, звук, осталось] [название блока] [назад, пауза, вперёд].
 * В центре огромный отсчёт с полосой прогресса, внизу раунд, следующий блок и цикл.
 * Разметка одна для обеих ориентаций, различаются только стили: в портретной название
 * блока строкой ниже кнопок, а «Осталось» переезжает из шапки вниз, между раундом и циклом.
 *
 * Тап по отсчёту — пауза, свайп влево — следующий блок, вправо — предыдущий (как кнопки).
 * В блоке без времени тап — «Готово»: ставить на паузу там нечего, пауза — кнопкой в шапке.
 *
 * Последнюю минуту блока отсчёт — только секунды, крупно на всю ширину. В блоках до минуты
 * так с самого начала («60», а не «01:00»), чтобы размер не прыгал через секунду после старта.
 *
 * Секундомер показывает прошедшее время, без предела у него нет «Осталось» и заливки.
 * «Осталось» нет и пока впереди есть секундомер без предела (повторения в тренировке по тексту).
 * В основном блоке AMRAP и For Time «вперёд» — «Стоп» (к итогу), раундов и циклов у них нет.
 * В тренировке по тексту раунд — раунд блока формата (x3), цикл — блок буквами, как в тексте:
 * «B/C» — блок B, последний — C.
 *
 * В тренировке по тексту вместо «Работа» — название упражнения, под ним мелко сторона
 * («Left Side», «Right Arm») или «Попеременно». На повторениях вместо отсчёта — их число:
 * секундомер вверх только сбивал, а сколько делать, видно не было.
 *
 * Повторения и отдых «сколько нужно» сами не кончаются: под отсчётом кнопка «Готово»
 * («Вперёд» у отдыха) — к следующему блоку; она подписывает, что делает тап по табло.
 * Отдых диапазоном отсчитывает сначала до минимума, потом до конца; после минимума
 * под названием — «Можно идти».
 */
export function RunBoard(v: RunView) {
  const t = useT()
  const { settings, sec } = v
  const cur = v.blocks[v.idx]!
  const next = v.blocks[v.idx + 1]
  const beat = isBeat(v)
  // Раунды и циклы — у интервалов и у тренировки по тексту (раунд блока и блок буквами).
  const stats = settings.mode === 'intervals' || settings.mode === 'workout'
  const rounds = cur.rn ?? settings.rounds
  const cycles = cur.cn ?? settings.cycles
  const result = isResultBlock(settings.mode, v.blocks, v.idx)
  // Впереди повторения или отдых «сколько нужно» — сколько осталось, неизвестно.
  const open = !knownRemaining(v.blocks, v.idx)
  // В тренировке по тексту вместо «Работа» — название упражнения.
  const label = cur.ex?.name ?? t.blocks[cur.t]
  const nextLabel = next && (next.ex?.name ?? t.blocks[next.t])
  const side = cur.ex?.side
  const sub = v.canGo ? t.canGo : side === 'alt' ? t.alternating : side ? t.limbs[side][cur.ex?.limb ?? 'side'] : undefined
  const reps = repsOf(cur)
  const nextReps = repsOf(next)
  const nextText = !next
    ? t.finish
    : nextReps !== undefined
      ? `${nextLabel} × ${nextReps}`
      : isOpen(next)
        ? nextLabel
        : `${nextLabel}: ${fmt(next.d)}`
  const shown = cur.up ? cur.d - sec : sec
  // Секундомер считает от нуля: только секунды, если весь он не дольше минуты.
  const short = cur.up ? cur.d <= 60 : v.sec < 60 || cur.d <= 60
  const gestures = useTapSwipe({ onTap: v.onTap, onSwipeLeft: v.onSwipeNext, onSwipeRight: v.onSwipePrev })

  return (
    <div className={'land' + (v.paused ? ' paused' : '')} data-t={cur.t}>
      {beat && <div className="flash" key={`f${sec}`} />}
      <div className="lhead">
        <div className="lleft">
          <CloseButton onConfirm={v.onExit} />
          <button className="lbtn" aria-label={v.soundOn ? t.soundOff : t.soundOn} onClick={v.onToggleSound}>
            <SoundIcon on={v.soundOn} />
          </button>
          {!open && (
            <div className="linfo">
              <span>{t.left}</span>
              <Clock seconds={v.remaining} />
            </div>
          )}
        </div>
        {/* С минимумом отдыха название въезжает заново, уже с «Можно идти». */}
        <div className={'ltitle' + (sub ? ' sub' : '')} key={`${v.idx}${v.canGo ? 'go' : ''}`}>
          <h1 className="llabel" style={{ '--chars': label.length } as CSSProperties}>
            {label}
          </h1>
          {sub && <p className="lsub">{sub}</p>}
        </div>
        <div className="lright">
          <button className="lbtn" aria-label={t.prev} onClick={v.onPrev}>
            <PrevIcon />
          </button>
          <button className="lbtn pp" aria-label={v.paused ? t.resume : t.pause} onClick={v.onPause}>
            {v.paused ? <PlayIcon /> : <PauseIcon />}
          </button>
          <button className="lbtn" aria-label={result ? t.stop : t.next} onClick={v.onNext}>
            {result ? <StopIcon /> : <NextIcon />}
          </button>
        </div>
      </div>

      <div className={'ltime' + (cur.open ? ' wait' : '')} {...gestures}>
        <div className={'lfill' + (isOpen(cur) ? ' off' : '')} ref={v.fillRef} />
        {reps !== undefined ? (
          <span className="lclock lreps" key={v.idx} style={{ '--n': String(reps).length } as CSSProperties}>
            <span>{reps}</span>
            <small>{t.reps(reps)}</small>
          </span>
        ) : (
          // Обёртка — для влёта цифр при старте, внутренний span пересоздаётся каждую секунду ради пульсации.
          <span className={'lclock' + (short ? ' short' : '')}>
            <span className={beat ? 'beat' : undefined} key={sec}>
              <Clock seconds={shown} short={short} />
            </span>
          </span>
        )}
        {cur.open && (
          <button
            className="ldone"
            // Не тап по табло (тот на паузе её только снимает) и не начало свайпа:
            // захват указателя на .ltime увёл бы click.
            onPointerDown={e => e.stopPropagation()}
            onClick={e => {
              e.stopPropagation()
              v.onDone()
            }}
          >
            {cur.t === 'rest' ? t.restGo : t.repsDone}
          </button>
        )}
        {v.hints}
      </div>

      <div className={'lbar' + (stats ? '' : ' solo')}>
        {stats && (
          <div className="lstat round" aria-label={t.roundOf(cur.r, rounds)}>
            {cur.r}
            <small>/{rounds}</small>
          </div>
        )}
        <div className="lup">{t.upNext}</div>
        <div className="lnext" data-t={next?.t ?? 'fin'}>
          <span>{nextText}</span>
        </div>
        {!open && (
          <div className="lremain">
            {t.left} <Clock seconds={v.remaining} />
          </div>
        )}
        {stats && (
          <div className="lstat cycle" aria-label={t.cycleOf(cur.c, cycles)}>
            {cur.ids?.[0] ?? cur.c}
            <small>/{cur.ids?.[1] ?? cycles}</small>
          </div>
        )}
      </div>
    </div>
  )
}
