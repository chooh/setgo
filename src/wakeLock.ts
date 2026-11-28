import { useEffect, useSyncExternalStore } from 'react'

/**
 * Запрет гаснуть экрану на время тренировки.
 *
 * Первый запрос делается прямо из обработчика нажатия «Начать»: WebKit может требовать
 * жест пользователя. Система отпускает блокировку, когда приложение уходит в фон, —
 * тогда запрос повторяется при возврате и при любом касании экрана тренировки.
 */
export type WakeStatus = 'off' | 'pending' | 'held' | 'failed' | 'unsupported'

let wanted = false
let sentinel: WakeLockSentinel | null = null
let pending = false
let status: WakeStatus = 'off'
const listeners = new Set<() => void>()

function setStatus(s: WakeStatus) {
  if (s === status) return
  status = s
  listeners.forEach(l => l())
}

export function acquireWakeLock() {
  if (!wanted || sentinel || pending) return
  if (!('wakeLock' in navigator)) return setStatus('unsupported')
  if (document.visibilityState !== 'visible') return
  pending = true
  setStatus('pending')
  navigator.wakeLock.request('screen').then(
    s => {
      pending = false
      if (!wanted) {
        void s.release().catch(() => {})
        return
      }
      sentinel = s
      setStatus('held')
      s.addEventListener('release', () => {
        if (sentinel !== s) return
        sentinel = null
        setStatus(wanted ? 'pending' : 'off')
        acquireWakeLock()
      })
    },
    () => {
      pending = false
      setStatus(wanted ? 'failed' : 'off')
    },
  )
}

export function keepScreenOn(on: boolean) {
  wanted = on
  if (on) return acquireWakeLock()
  const s = sentinel
  sentinel = null
  setStatus('off')
  void s?.release().catch(() => {})
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') acquireWakeLock()
})

/** Держит экран включённым, пока компонент смонтирован; возвращает состояние запрета. */
export function useWakeLock(): WakeStatus {
  useEffect(() => {
    keepScreenOn(true)
    return () => keepScreenOn(false)
  }, [])
  return useSyncExternalStore(
    l => {
      listeners.add(l)
      return () => listeners.delete(l)
    },
    () => status,
  )
}
