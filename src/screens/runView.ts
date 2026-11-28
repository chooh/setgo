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
  /** Прогресс текущего блока, 0…1. */
  progress: number
  paused: boolean
  soundOn: boolean
  /** Подсказки «звук выключен системой» и «экран может погаснуть». */
  hints: ReactNode
  /** Заполнение текущего блока — Run двигает его каждый кадр через CSS-переменную --progress. */
  fillRef: Ref<HTMLDivElement>
  onExit: () => void
  onPrev: () => void
  onNext: () => void
  onPause: () => void
  onToggleSound: () => void
}

/** Последние 3 секунды блока — отсчёт со вспышкой. */
export const isBeat = (v: RunView) => !v.paused && v.sec >= 1 && v.sec <= 3
