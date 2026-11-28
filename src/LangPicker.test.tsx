// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { LangProvider, detectLang } from './i18n'
import { LangPicker } from './LangPicker'

const Picker = () => (
  <LangProvider>
    <LangPicker />
  </LangProvider>
)

beforeEach(() => localStorage.setItem('setgo-lang', 'ru'))
afterEach(() => {
  cleanup()
  localStorage.clear()
})

it('выбранный язык запоминается', () => {
  render(<Picker />)
  fireEvent.click(screen.getByRole('button', { name: 'Язык: Русский' }))
  expect(screen.getByRole('option', { name: /Русский/, selected: true })).toBeTruthy()
  fireEvent.click(screen.getByRole('option', { name: /English/ }))
  expect(screen.queryByRole('listbox')).toBeNull()
  expect(localStorage.getItem('setgo-lang')).toBe('en')

  cleanup()
  render(<Picker />)
  expect(screen.getByRole('button', { name: 'Language: English' }).textContent).toBe('EN')
})

it('выбор с клавиатуры', () => {
  render(<Picker />)
  fireEvent.click(screen.getByRole('button', { name: /Язык/ }))
  const list = screen.getByRole('listbox')
  expect(document.activeElement).toBe(list)
  // Русский в конце латиницы — следующий за ним Українська.
  fireEvent.keyDown(list, { key: 'ArrowDown' })
  fireEvent.keyDown(list, { key: 'Enter' })
  expect(localStorage.getItem('setgo-lang')).toBe('uk')
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Мова: Українська' }))
})

it('закрывается по Escape и по нажатию вне списка', () => {
  render(<Picker />)
  const button = screen.getByRole('button', { name: /Язык/ })
  fireEvent.click(button)
  fireEvent.keyDown(screen.getByRole('listbox'), { key: 'Escape' })
  expect(screen.queryByRole('listbox')).toBeNull()
  fireEvent.click(button)
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('listbox')).toBeNull()
})

it('язык браузера: первый поддерживаемый, иначе английский', () => {
  expect(detectLang(['ro-RO', 'en-US'])).toBe('ro')
  expect(detectLang(['ja-JP', 'pt-BR', 'uk'])).toBe('uk')
  expect(detectLang(['ja-JP'])).toBe('en')
})
