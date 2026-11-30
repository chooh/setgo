import { useRef, type PointerEvent } from 'react'

/** Минимальная длина свайпа. */
const SWIPE_PX = 30
/** Минимальная скорость в момент отпускания, px/мс — как у Hammer.js. */
const SWIPE_SPEED = 0.3
/** За какое время до отпускания меряем скорость. */
const SPEED_WINDOW_MS = 100

type Point = { x: number; y: number; t: number }

type Handlers = {
  onTap: () => void
  /** Свайп влево — как листать вперёд. */
  onSwipeLeft: () => void
  onSwipeRight: () => void
}

/**
 * Тап и горизонтальный свайп по элементу.
 *
 * Тап — обычный click: что считать тапом, решает браузер по системному порогу.
 * Свайпа в вебе нет, распознаём сами, как это делают ОС и библиотеки: быстрый взмах,
 * больше горизонтальный, чем вертикальный. Скорость меряем на последних SPEED_WINDOW_MS,
 * чтобы медленное перетаскивание не считалось, а взмах после задержки пальца — считался.
 * Click после свайпа (если палец отпустили на том же элементе) пропускаем.
 */
export function useTapSwipe(h: Handlers) {
  const g = useRef<{ id: number; start: Point; recent: Point[] } | null>(null)
  const swiped = useRef(false)

  const track = (p: Point) => {
    const recent = g.current!.recent
    recent.push(p)
    // recent[0] — последняя точка не позже начала окна: от неё и меряем скорость.
    while (recent.length > 1 && recent[1]!.t <= p.t - SPEED_WINDOW_MS) recent.shift()
  }
  // Время события, а не обработки: если главный поток занят, события приходят пачкой.
  const point = (e: PointerEvent): Point => ({ x: e.clientX, y: e.clientY, t: e.timeStamp })

  return {
    onPointerDown: (e: PointerEvent) => {
      swiped.current = false
      if (!e.isPrimary || e.button !== 0) return
      // У касаний захват неявный, у мыши — нет: без него свайп, ушедший за край, теряется.
      // В jsdom (тесты) захвата нет.
      e.currentTarget.setPointerCapture?.(e.pointerId)
      const p = point(e)
      g.current = { id: e.pointerId, start: p, recent: [p] }
    },
    onPointerMove: (e: PointerEvent) => {
      if (g.current?.id === e.pointerId) track(point(e))
    },
    onPointerUp: (e: PointerEvent) => {
      if (g.current?.id !== e.pointerId) return
      const end = point(e)
      track(end)
      const { start, recent } = g.current
      g.current = null
      const dx = end.x - start.x
      const dy = end.y - start.y
      // pointermove приходит только при движении: до следующей точки палец стоял в recent[0].
      const from = recent[0]!
      const speed = (end.x - from.x) / Math.max(1, end.t - Math.max(from.t, end.t - SPEED_WINDOW_MS))
      if (Math.abs(dx) < SWIPE_PX || Math.abs(dx) <= Math.abs(dy)) return
      if (Math.abs(speed) < SWIPE_SPEED || Math.sign(speed) !== Math.sign(dx)) return
      swiped.current = true
      if (dx < 0) h.onSwipeLeft()
      else h.onSwipeRight()
    },
    onPointerCancel: (e: PointerEvent) => {
      if (g.current?.id === e.pointerId) g.current = null
    },
    onClick: () => {
      if (swiped.current) swiped.current = false
      else h.onTap()
    },
  }
}
