/**
 * Отклик на нажатие: пока палец на кнопке, у неё класс .down (сжимается, меняет цвет),
 * при отпускании она пружинит обратно (переходы — в styles.css).
 * Не :active: на iOS он срабатывает с задержкой и не виден при быстром касании,
 * поэтому класс держится не меньше MIN_MS.
 */
const MIN_MS = 120

let pressed: Element | null = null
let pressedAt = 0

function release() {
  const b = pressed
  if (!b) return
  pressed = null
  setTimeout(() => b.classList.remove('down'), Math.max(0, MIN_MS - (performance.now() - pressedAt)))
}

export function installPressFeedback() {
  document.addEventListener(
    'pointerdown',
    e => {
      const b = (e.target as Element | null)?.closest?.('button')
      if (!b || b.disabled) return
      release()
      pressed = b
      pressedAt = performance.now()
      b.classList.add('down')
    },
    { passive: true },
  )
  addEventListener('pointerup', release)
  addEventListener('pointercancel', release)
  // С клавиатуры — короткое нажатие той же анимацией.
  document.addEventListener('keydown', e => {
    const b = e.target as Element
    if ((e.key === 'Enter' || e.key === ' ') && b instanceof HTMLButtonElement && !e.repeat) {
      b.classList.add('down')
      setTimeout(() => b.classList.remove('down'), 140)
    }
  })
}
