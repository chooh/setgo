import { useRegisterSW } from 'virtual:pwa-register/react'

/**
 * Обновление приложения. Service worker скачивает новую версию в фоне и ждёт;
 * когда она готова, ready = true, а apply() перезагружает приложение уже на ней.
 *
 * Браузер сам проверяет обновление только при запуске, а iOS установленное приложение
 * обычно не перезапускает — разворачивает из памяти. Поэтому проверяем ещё и при
 * каждом возврате в приложение.
 */
export function useAppUpdate(): { ready: boolean; apply: () => void } {
  const {
    needRefresh: [ready],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible' && navigator.onLine) void registration.update().catch(() => {})
      })
    },
  })
  return { ready, apply: () => void updateServiceWorker(true) }
}
