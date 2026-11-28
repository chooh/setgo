// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { InstallButton } from './InstallButton'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('в обычном браузере без события установки кнопки нет', () => {
  render(<InstallButton />)
  expect(screen.queryByRole('button', { name: 'Установить' })).toBeNull()
})

it('на iPhone показывает инструкцию', () => {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X)')
  render(<InstallButton />)
  fireEvent.click(screen.getByRole('button', { name: 'Установить' }))
  expect(screen.getByRole('dialog', { name: 'Установка на iPhone' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Понятно' }))
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('в Chromium открывает системное окно установки', async () => {
  const prompt = vi.fn(() => Promise.resolve())
  render(<InstallButton />)
  act(() => {
    window.dispatchEvent(
      Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt,
        userChoice: Promise.resolve({ outcome: 'accepted' }),
      }),
    )
  })
  await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Установить' })))
  expect(prompt).toHaveBeenCalledOnce()
  expect(screen.queryByRole('button', { name: 'Установить' })).toBeNull()
})
