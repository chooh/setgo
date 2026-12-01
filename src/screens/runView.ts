import type { ReactNode, Ref } from 'react'
import type { Block, Settings } from '../workout'

/**
 * Всё, что раскладка экрана тренировки показывает и чем управляет.
 * Таймер, сигналы и обработчики живут в Run, раскладки только рисуют.
 */
export type RunView = {
  settings: Settings
  blocks: Block[]
  /** Индекс текущего блока. */
  idx: number
  /** Секунд до конца текущего блока. */
  sec: number
  /** Секунд до конца тренировки. */
  remaining: number
  paused: boolean
  soundOn: boolean
  /** Подсказки «звук выключен системой» и «экран может погаснуть». */
  hints: ReactNode
  /** Заполнение текущего блока — его анимирует Run (см. blockFill.ts). */
  fillRef: Ref<HTMLDivElement>
  onExit: () => void
  onPrev: () => void
  onNext: () => void
  onPause: () => void
  /** Тап по отсчёту — обычно пауза, см. Run. */
  onTap: () => void
  /** Свайп к следующему блоку — в последнем ничего не делает, см. Run. */
  onSwipeNext: () => void
  /** Свайп к предыдущему блоку — в основном блоке AMRAP и For Time ничего не делает, см. Run. */
  onSwipePrev: () => void
  onToggleSound: () => void
}

/** Последние 3 секунды блока — отсчёт со вспышкой. */
export const isBeat = (v: RunView) => !v.paused && v.sec >= 1 && v.sec <= 3
