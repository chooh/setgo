import { createContext, useContext, useEffect, type ReactNode } from 'react'
import { usePersistent } from './storage'
import { STRINGS, type Dict, type Lang } from './strings'

const NAMES: { code: Lang; name: string }[] = [
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'es', name: 'Español' },
  { code: 'fr', name: 'Français' },
  { code: 'it', name: 'Italiano' },
  { code: 'pl', name: 'Polski' },
  { code: 'ro', name: 'Română' },
  { code: 'ru', name: 'Русский' },
  { code: 'uk', name: 'Українська' },
]
/** Языки в списке выбора — по названию. */
export const LANGS = NAMES.sort((a, b) => a.name.localeCompare(b.name, 'en'))

const isLang = (code: string): code is Lang => code in STRINGS

/** Первый поддерживаемый язык из настроек браузера, иначе английский. */
export function detectLang(languages: readonly string[] = navigator.languages): Lang {
  for (const l of languages) {
    const code = l.slice(0, 2).toLowerCase()
    if (isLang(code)) return code
  }
  return 'en'
}

type I18n = { lang: Lang; setLang: (l: Lang) => void; t: Dict }

// Без провайдера (тесты отдельных компонентов) — русский.
const LangContext = createContext<I18n>({ lang: 'ru', setLang: () => {}, t: STRINGS.ru })

export const useLang = () => useContext(LangContext)
/** Строки интерфейса на выбранном языке. */
export const useT = () => useContext(LangContext).t

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLang] = usePersistent<Lang>('setgo-lang', detectLang(), raw => (isLang(raw) ? raw : detectLang()))
  const t = STRINGS[lang]
  useEffect(() => {
    document.documentElement.lang = lang
    document.title = t.title
  }, [lang, t])
  return <LangContext.Provider value={{ lang, setLang, t }}>{children}</LangContext.Provider>
}
