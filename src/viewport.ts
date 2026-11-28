/**
 * Обход ошибки iOS: в приложении, установленном на домашний экран, со статус-баром
 * black-translucent страница начинается под статус-баром, а высота окна (100%, 100vh,
 * innerHeight) меньше экрана на его высоту — внизу остаётся пустая полоса.
 * Поэтому на iOS в этом режиме высоту приложения берём из размеров экрана.
 *
 * navigator.standalone есть только в iOS/iPadOS; на Android и в браузере
 * --app-height не задаётся и действует обычные 100%.
 */
export function fitToScreen() {
  if ((navigator as Navigator & { standalone?: boolean }).standalone !== true) return

  const update = () => {
    // screen.width/height на iOS не меняются при повороте — это размеры в портрете.
    const portrait = window.matchMedia('(orientation: portrait)').matches
    const screenHeight = portrait ? screen.height : screen.width
    const height = Math.max(window.innerHeight, screenHeight)
    document.documentElement.style.setProperty('--app-height', `${height}px`)
  }
  update()
  window.addEventListener('resize', update)
  window.addEventListener('orientationchange', update)
}
