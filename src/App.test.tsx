// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { App } from './App'

const current = () => document.querySelector('.blk.cur')!.textContent

beforeEach(() => {
  localStorage.clear()
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance'] })
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('настройка → тренировка → завершение', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  expect(screen.getByText('04:00')).toBeTruthy() // 10 + 8×20 + 7×10
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ work: 20, rest: 10, cycles: 1 })

  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(current()).toContain('Приготовьтесь')
  expect(screen.getByText('04:00')).toBeTruthy()

  act(() => vi.advanceTimersByTime(10_100))
  expect(current()).toContain('Раунд 1 из 8')

  fireEvent.click(screen.getByRole('button', { name: 'Пауза' }))
  act(() => vi.advanceTimersByTime(60_000))
  expect(document.querySelector('#ribbon.paused')).toBeTruthy()
  expect(current()).toContain('Раунд 1 из 8')
  fireEvent.click(screen.getByRole('button', { name: 'Продолжить' }))

  act(() => vi.advanceTimersByTime(250_000))
  expect(screen.getByText('Готово!')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'К настройкам' }))
  expect(screen.getByRole('button', { name: 'Начать' })).toBeTruthy()
})

it('выход из тренировки требует подтверждения', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const close = screen.getByRole('button', { name: 'Завершить тренировку' })
  fireEvent.click(close)
  expect(screen.getByText('Завершить?')).toBeTruthy()
  act(() => vi.advanceTimersByTime(3_000))
  expect(screen.queryByText('Завершить?')).toBeNull()
  fireEvent.click(close)
  fireEvent.click(close)
  expect(screen.getByRole('button', { name: 'Начать' })).toBeTruthy()
})
