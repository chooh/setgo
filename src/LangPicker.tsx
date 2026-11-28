import { useEffect, useRef, useState } from 'react'
import { ChevronIcon, GlobeIcon } from './icons'
import { LANGS, useLang } from './i18n'

export function LangPicker() {
  const { lang, setLang, t } = useLang()
  const [open, setOpen] = useState(false)
  const [focus, setFocus] = useState(0)
  const root = useRef<HTMLDivElement>(null)
  const list = useRef<HTMLUListElement>(null)
  const button = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return
    list.current?.focus()
    const outside = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])

  useEffect(() => {
    // В jsdom scrollIntoView нет.
    if (open) list.current?.children[focus]?.scrollIntoView?.({ block: 'nearest' })
  }, [open, focus])

  const toggle = () => {
    if (!open) setFocus(LANGS.findIndex(l => l.code === lang))
    setOpen(!open)
  }
  const close = () => {
    setOpen(false)
    button.current?.focus()
  }
  const pick = (i: number) => {
    setLang(LANGS[i]!.code)
    close()
  }

  return (
    <div className="lang" ref={root}>
      <button
        ref={button}
        className="langbtn"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={t.language(LANGS.find(l => l.code === lang)!.name)}
        onClick={toggle}
      >
        <GlobeIcon />
        {lang.toUpperCase()}
        <ChevronIcon />
      </button>
      {open && (
        <ul
          ref={list}
          className="langlist"
          role="listbox"
          aria-label={t.chooseLanguage}
          aria-activedescendant={`lang-${LANGS[focus]!.code}`}
          tabIndex={-1}
          onKeyDown={e => {
            if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
              e.preventDefault()
              setFocus(f => (f + (e.key === 'ArrowDown' ? 1 : -1) + LANGS.length) % LANGS.length)
            } else if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              pick(focus)
            } else if (e.key === 'Escape') {
              close()
            } else if (e.key === 'Tab') {
              setOpen(false)
            }
          }}
        >
          {LANGS.map((l, i) => (
            <li
              key={l.code}
              id={`lang-${l.code}`}
              role="option"
              aria-selected={l.code === lang}
              className={i === focus ? 'focus' : undefined}
              onClick={() => pick(i)}
            >
              {l.name}
              <span className="lcode">{l.code.toUpperCase()}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
