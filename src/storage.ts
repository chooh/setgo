import { useEffect, useState, type Dispatch, type SetStateAction } from 'react'

/** Состояние, сохраняемое в localStorage. Ошибки хранилища (приватный режим) игнорируются. */
export function usePersistent<T>(key: string, initial: T, parse: (raw: string) => T): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw === null ? initial : parse(raw)
    } catch {
      return initial
    }
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, typeof value === 'string' ? value : JSON.stringify(value))
    } catch {
      /* хранилище недоступно */
    }
  }, [key, value])
  return [value, setValue]
}
