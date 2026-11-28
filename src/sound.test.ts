// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'

class FakeContext {
  static instances: FakeContext[] = []
  state = 'suspended'
  sampleRate = 48000
  onstatechange: (() => void) | null = null
  resume = vi.fn(() => {
    this.state = 'running'
    return Promise.resolve()
  })
  close = vi.fn(() => Promise.resolve())
  constructor() {
    FakeContext.instances.push(this)
  }
  createBuffer() {
    return {}
  }
  createBufferSource() {
    return { connect() {}, start() {} }
  }
}

beforeEach(() => {
  vi.resetModules()
  FakeContext.instances = []
  vi.stubGlobal('AudioContext', FakeContext)
})

it('будит звук, прерванный системой (в Safari — состояние interrupted)', async () => {
  const { ensureAudio } = await import('./sound')
  ensureAudio()
  const ctx = FakeContext.instances[0]!
  expect(ctx.resume).toHaveBeenCalledOnce()

  ctx.state = 'interrupted' // приложение ушло в фон
  ensureAudio()
  expect(ctx.resume).toHaveBeenCalledTimes(2)
  expect(FakeContext.instances).toHaveLength(1)
})

it('любое касание будит звук', async () => {
  await import('./sound')
  document.body.dispatchEvent(new Event('touchend', { bubbles: true }))
  expect(FakeContext.instances).toHaveLength(1)
  expect(FakeContext.instances[0]!.resume).toHaveBeenCalledOnce()
})

it('закрытый контекст пересоздаётся', async () => {
  const { ensureAudio } = await import('./sound')
  ensureAudio()
  FakeContext.instances[0]!.state = 'closed'
  ensureAudio()
  expect(FakeContext.instances).toHaveLength(2)
})

it('режим звука выбирает аудиосессию iOS', async () => {
  const session = { type: 'auto' }
  vi.stubGlobal('navigator', Object.assign(Object.create(navigator), { audioSession: session }))
  const { setSoundMode } = await import('./sound')
  setSoundMode('playback')
  expect(session.type).toBe('playback')
  setSoundMode('ambient')
  expect(session.type).toBe('ambient')
  setSoundMode('off')
  expect(session.type).toBe('ambient')
})
