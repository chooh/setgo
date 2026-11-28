import { useSyncExternalStore } from 'react'

export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    l => {
      const mq = window.matchMedia?.(query)
      mq?.addEventListener('change', l)
      return () => mq?.removeEventListener('change', l)
    },
    () => window.matchMedia?.(query).matches ?? false,
  )
}
