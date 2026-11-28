import { useSyncExternalStore } from 'react'

/**
 * Установка PWA.
 *
 * Chromium (Chrome, Edge на Android и десктопе) присылает beforeinstallprompt — его
 * откладываем и показываем системное окно по кнопке. Safari на iOS такого события
 * не знает, установить оттуда можно только вручную: «Поделиться» → «На экран „Домой“».
 */
type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export type InstallKind = 'prompt' | 'ios' | null

let deferred: BeforeInstallPromptEvent | null = null
let installed = false
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(l => l())

// Событие может прийти до монтирования React — слушаем с загрузки модуля.
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault()
  deferred = e as BeforeInstallPromptEvent
  notify()
})
window.addEventListener('appinstalled', () => {
  deferred = null
  installed = true
  notify()
})

function isStandalone() {
  return (
    window.matchMedia?.('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  )
}

function isIOS() {
  // iPadOS представляется Mac'ом — отличаем по сенсорному экрану.
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1)
}

function kind(): InstallKind {
  if (installed || isStandalone()) return null
  if (deferred) return 'prompt'
  return isIOS() ? 'ios' : null
}

/** Показать системное окно установки (только для kind === 'prompt'). */
export async function promptInstall() {
  const e = deferred
  if (!e) return
  // Отложенное событие одноразовое: после prompt() его нельзя использовать снова.
  deferred = null
  notify()
  await e.prompt()
  const { outcome } = await e.userChoice
  if (outcome === 'accepted') installed = true
  notify()
}

export function useInstallKind(): InstallKind {
  return useSyncExternalStore(l => {
    listeners.add(l)
    return () => listeners.delete(l)
  }, kind)
}
