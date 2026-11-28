import { useEffect } from 'react'

/** Не даёт экрану погаснуть, пока компонент смонтирован; переподключается при возврате во вкладку. */
export function useWakeLock() {
  useEffect(() => {
    let lock: WakeLockSentinel | null = null
    let alive = true
    const request = async () => {
      try {
        if (!('wakeLock' in navigator)) return
        const l = await navigator.wakeLock.request('screen')
        if (alive) lock = l
        else void l.release()
      } catch {
        /* отказ браузера — не критично */
      }
    }
    const onVisible = () => {
      if (document.visibilityState === 'visible') void request()
    }
    void request()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      alive = false
      document.removeEventListener('visibilitychange', onVisible)
      void lock?.release().catch(() => {})
    }
  }, [])
}
