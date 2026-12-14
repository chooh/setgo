import type { ReactNode, Ref } from 'react'
import { isOpen, type Block, type Settings } from '../workout'

/**
 * Всё, что раскладка экрана тренировки показывает и чем управляет.
 * Таймер, сигналы и обработчики живут в Run, раскладки только рисуют.
 */
export type RunView = {
  settings: Settings
  blocks: Block[]
  /** Индекс текущего блока. */
  idx: number
  /** Секунд до ближайшего сигнала: до конца блока, у отдыха диапазоном сначала до минимума. */
  sec: number
  /** Отдых диапазоном прошёл минимум — можно идти. */
  canGo: boolean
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
  /** Тап по отсчёту — обычно пауза, в блоке без времени — «Готово», см. Run. */
  onTap: () => void
  /** Кнопка «Готово» («Вперёд») в блоке без времени — дальше, даже с паузы. */
  onDone: () => void
  /** Свайп к следующему блоку — в последнем ничего не делает, см. Run. */
  onSwipeNext: () => void
  /** Свайп к предыдущему блоку — в основном блоке AMRAP и For Time ничего не делает, см. Run. */
  onSwipePrev: () => void
  onToggleSound: () => void
}

/** Последние 3 секунды до сигнала — отсчёт со вспышкой. У секундомера без предела сигнала нет. */
export const isBeat = (v: RunView) => !v.paused && !isOpen(v.blocks[v.idx]!) && v.sec >= 1 && v.sec <= 3
