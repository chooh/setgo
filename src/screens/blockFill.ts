import { useEffect, useRef } from 'react'
import type { WorkoutTimer } from '../timer'

/**
 * Заливка текущего блока: слева направо в альбомной ориентации, сверху вниз в портретной.
 *
 * Анимация transform через Web Animations от текущего прогресса до конца блока: её ведёт
 * композитор, главный поток не просыпается каждый кадр (раньше цикл requestAnimationFrame
 * выставлял CSS-переменную 60–120 раз в секунду всю тренировку, даже на паузе).
 * Анимацию перезапускают при всём, что меняет ход времени: смена блока, пауза, перемотка,
 * поворот экрана (меняется ось) и возврат в приложение: анимация идёт по монотонным
 * часам документа, а они на iOS, по-видимому, стоят, пока телефон спит (см. timer.ts).
 */
export function useBlockFill(timer: WorkoutTimer) {
  const ref = useRef<HTMLDivElement>(null)
  const restart = useRef(() => {})

  useEffect(() => {
    const el = ref.current
    // jsdom (тесты) Web Animations не умеет.
    if (!el || typeof el.animate !== 'function') return
    const portrait = window.matchMedia('(orientation: portrait)')
    let anim: Animation | undefined

    restart.current = () => {
      anim?.cancel()
      const now = Date.now()
      const scale = portrait.matches ? 'scaleY' : 'scaleX'
      anim = el.animate([{ transform: `${scale}(${timer.progress(now)})` }, { transform: `${scale}(1)` }], {
        duration: Math.max(0, timer.remaining(now)),
        fill: 'forwards',
      })
      if (timer.paused) anim.pause()
    }
    const sync = () => restart.current()
    const onVisible = () => document.visibilityState === 'visible' && sync()

    restart.current()
    portrait.addEventListener('change', sync)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      portrait.removeEventListener('change', sync)
      document.removeEventListener('visibilitychange', onVisible)
      anim?.cancel()
      restart.current = () => {}
    }
  }, [timer])

  return { ref, restart: () => restart.current() }
}
