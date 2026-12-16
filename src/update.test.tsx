// @vitest-environment jsdom
import { cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { Setup } from './screens/Setup'
import { useAppUpdate } from './update'
import { DEFAULTS } from './workout'

const sw = vi.hoisted(() => ({
  needRefresh: false,
  updateServiceWorker: vi.fn(() => Promise.resolve()),
  options: undefined as undefined | { onRegisteredSW?: (url: string, r: unknown) => void },
}))
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: (options: typeof sw.options) => {
    sw.options = options
    return { needRefresh: [sw.needRefresh, () => {}], offlineReady: [false, () => {}], updateServiceWorker: sw.updateServiceWorker }
  },
}))

afterEach(cleanup)

it('при возврате в приложение проверяет обновление', () => {
  renderHook(() => useAppUpdate())
  const registration = { update: vi.fn(() => Promise.resolve()) }
  sw.options!.onRegisteredSW!('./sw.js', registration)
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  expect(registration.update).toHaveBeenCalledOnce()
})

it('готовая новая версия: apply перезагружает на неё', () => {
  sw.needRefresh = true
  const { result } = renderHook(() => useAppUpdate())
  expect(result.current.ready).toBe(true)
  result.current.apply()
  expect(sw.updateServiceWorker).toHaveBeenCalledWith(true)
})

it('экран настройки показывает «Обновить», только когда есть новая версия', () => {
  const props = { settings: DEFAULTS, onChange: () => {}, onStart: () => {}, sound: 'beep' as const, onSound: () => {}, session: 'ambient' as const, onSession: () => {} }
  const { rerender } = render(<Setup {...props} />)
  expect(screen.queryByText('Доступна новая версия')).toBeNull()
  const onUpdate = vi.fn()
  rerender(<Setup {...props} onUpdate={onUpdate} />)
  fireEvent.click(screen.getByRole('button', { name: 'Обновить' }))
  expect(onUpdate).toHaveBeenCalledOnce()
})
