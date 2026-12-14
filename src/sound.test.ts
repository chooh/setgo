// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

type Resume = 'run' | 'hang' | 'reject'

class FakeContext {
  static instances: FakeContext[] = []
  /** Как ответит resume() у следующих созданных контекстов. */
  static nextResume: Resume = 'run'
  static failCreate = false
  state = 'suspended'
  sampleRate = 48000
  onstatechange: (() => void) | null = null
  resume = vi.fn(() => resumeAs(this, FakeContext.nextResume))
  close = vi.fn(() => Promise.resolve())
  constructor() {
    if (FakeContext.failCreate) throw new Error('NotSupportedError')
    FakeContext.instances.push(this)
  }
  createBuffer() {
    return {}
  }
  createBufferSource() {
    return { connect() {}, start() {} }
  }
}

function resumeAs(ctx: FakeContext, r: Resume) {
  if (r === 'hang') return new Promise<void>(() => {}) // iOS: прерванный может не ответить
  if (r === 'reject') return Promise.reject(new Error('InvalidStateError'))
  ctx.state = 'running'
  ctx.onstatechange?.()
  return Promise.resolve()
}

// Модуль при импорте вешает обработчики на document; vi.resetModules() их не снимает —
// снимаем сами, иначе касания в одном тесте будят копии модуля из прошлых.
const added: [string, EventListenerOrEventListenerObject, boolean | AddEventListenerOptions | undefined][] = []

beforeEach(() => {
  vi.resetModules()
  FakeContext.instances = []
  FakeContext.nextResume = 'run'
  FakeContext.failCreate = false
  vi.stubGlobal('AudioContext', FakeContext)
  const add = document.addEventListener.bind(document)
  vi.spyOn(document, 'addEventListener').mockImplementation((type, l, o) => {
    added.push([type, l, o])
    add(type, l, o)
  })
})

afterEach(() => {
  for (const [type, l, o] of added.splice(0)) document.removeEventListener(type, l, o)
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

const tap = () => document.body.dispatchEvent(new Event('click', { bubbles: true }))
const touch = () => document.body.dispatchEvent(new Event('touchend', { bubbles: true }))

/** Приложение ушло в фон и вернулось. */
function background() {
  const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden')
  document.dispatchEvent(new Event('visibilitychange'))
  visibility.mockReturnValue('visible')
  document.dispatchEvent(new Event('visibilitychange'))
  visibility.mockRestore()
}

async function load() {
  const sound = await import('./sound')
  const status = renderHook(() => sound.useAudioStatus())
  return { ...sound, status: () => status.result.current }
}

it('будит звук, прерванный системой (в Safari — состояние interrupted)', async () => {
  const { ensureAudio } = await load()
  ensureAudio()
  const ctx = FakeContext.instances[0]!
  expect(ctx.resume).toHaveBeenCalledOnce()

  ctx.state = 'interrupted' // приложение ушло в фон
  ensureAudio()
  expect(ctx.resume).toHaveBeenCalledTimes(2)
  expect(FakeContext.instances).toHaveLength(1)
})

it('любое касание будит звук', async () => {
  await load()
  touch()
  expect(FakeContext.instances).toHaveLength(1)
  expect(FakeContext.instances[0]!.resume).toHaveBeenCalledOnce()
})

it('закрытый контекст пересоздаётся', async () => {
  const { ensureAudio } = await load()
  ensureAudio()
  FakeContext.instances[0]!.state = 'closed'
  ensureAudio()
  expect(FakeContext.instances).toHaveLength(2)
})

it('касание не пересоздаёт рабочий контекст', async () => {
  await load()
  tap()
  touch()
  tap()
  expect(FakeContext.instances).toHaveLength(1)
  expect(FakeContext.instances[0]!.close).not.toHaveBeenCalled()
})

it('после ухода в фон тап заменяет контекст, даже «running», а свайп — нет', async () => {
  await load()
  tap()
  const old = FakeContext.instances[0]!
  expect(old.state).toBe('running')

  background()
  touch() // конец свайпа: iOS не считает его жестом
  expect(old.close).not.toHaveBeenCalled()
  expect(FakeContext.instances).toHaveLength(1)

  tap()
  expect(old.close).toHaveBeenCalledOnce()
  expect(FakeContext.instances).toHaveLength(2)

  tap()
  expect(FakeContext.instances).toHaveLength(2)
})

it('пока новый контекст просыпается, статус — «работает»', async () => {
  const { status } = await load()
  act(tap)
  expect(status()).toBe('running')

  background()
  FakeContext.nextResume = 'hang'
  act(tap)
  expect(FakeContext.instances).toHaveLength(2)
  expect(FakeContext.instances[1]!.state).toBe('suspended')
  expect(status()).toBe('running')
})

it('проснувшийся новый контекст снова может показать «звук выключен»', async () => {
  const { status } = await load()
  act(tap)
  background()
  act(tap)
  const fresh = FakeContext.instances[1]!
  expect(fresh.state).toBe('running')

  act(() => {
    fresh.state = 'interrupted' // звонок
    fresh.onstatechange?.()
  })
  expect(status()).toBe('locked')
})

it('если новый контекст не проснулся — статус «звук выключен», следующий тап создаёт ещё один', async () => {
  const { status } = await load()
  tap()
  background()
  FakeContext.nextResume = 'reject'
  await act(async () => tap())
  expect(status()).toBe('locked')

  FakeContext.nextResume = 'run'
  act(tap)
  expect(FakeContext.instances).toHaveLength(3)
  expect(status()).toBe('running')
})

it('если новый контекст не создаётся, остаётся старый', async () => {
  const { status } = await load()
  act(tap)
  const old = FakeContext.instances[0]!
  background()
  FakeContext.failCreate = true
  act(tap)
  expect(old.close).not.toHaveBeenCalled()
  expect(status()).toBe('running')

  // Замену пробуем снова на следующем тапе.
  FakeContext.failCreate = false
  tap()
  expect(old.close).toHaveBeenCalledOnce()
  expect(FakeContext.instances).toHaveLength(2)
})

it('прерванный контекст не закрывается, пока ждёт конца прерывания (звонок, Siri)', async () => {
  vi.useFakeTimers()
  const { ensureAudio } = await load()
  ensureAudio()
  const ctx = FakeContext.instances[0]!
  ctx.state = 'interrupted'
  ctx.resume.mockImplementation(() => new Promise<void>(() => {}))
  ensureAudio()
  vi.advanceTimersByTime(60_000)
  expect(ctx.close).not.toHaveBeenCalled()
  expect(FakeContext.instances).toHaveLength(1)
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

type FakeUtterance = { text: string; onend: (() => void) | null }

/** Речь браузера: said — сказанное, synth.last — последняя фраза, чтобы «договорить» её. */
function stubSpeech() {
  const said: string[] = []
  const synth = {
    speaking: false,
    pending: false,
    last: null as FakeUtterance | null,
    getVoices: () => [],
    cancel: vi.fn(),
    speak: (u: FakeUtterance) => {
      said.push(u.text)
      synth.last = u
    },
  }
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      volume = 1
      onend: (() => void) | null = null
      onerror: (() => void) | null = null
      constructor(public text: string) {}
    },
  )
  vi.stubGlobal('speechSynthesis', synth)
  return { said, synth }
}

it('отсчёт и начало блока — голосом: «3, 2, 1» и «Work» или «Rest»', async () => {
  const { said } = stubSpeech()
  const { countVoice, changeVoice } = await import('./sound')
  ;[3, 2, 1].forEach(countVoice)
  changeVoice('work')
  changeVoice('rest')
  changeVoice('long')
  changeVoice('prep') // у подготовки слова нет — обычный сигнал
  expect(said).toEqual(['3', '2', '1', 'Work', 'Rest', 'Rest'])
})

it('без звука голос молчит', async () => {
  const { said } = stubSpeech()
  const { countVoice, changeVoice, setSoundMode } = await import('./sound')
  setSoundMode('off')
  countVoice(3)
  changeVoice('work')
  expect(said).toEqual([])
})

it('речь будится тапом один раз, после фона — снова', async () => {
  const { said } = stubSpeech()
  await load()
  tap()
  tap()
  expect(said).toEqual([''])
  background()
  tap()
  expect(said).toEqual(['', ''])
})

it('обрывает предыдущую фразу, только если она звучит, и говорит после паузы', async () => {
  vi.useFakeTimers()
  const { said, synth } = stubSpeech()
  const { countVoice } = await import('./sound')
  countVoice(3)
  expect(synth.cancel).not.toHaveBeenCalled()

  synth.speaking = true
  countVoice(2)
  expect(synth.cancel).toHaveBeenCalledOnce()
  expect(said).toEqual(['3'])
  vi.advanceTimersByTime(50)
  expect(said).toEqual(['3', '2'])
})

it('пока звучит речь, прерванный ею контекст — «работает», после фразы будится', async () => {
  vi.useFakeTimers()
  const { synth } = stubSpeech()
  const { countVoice, status } = await load()
  act(tap)
  const ctx = FakeContext.instances[0]!
  act(() => countVoice(3))
  act(() => {
    ctx.state = 'interrupted' // речь забрала аудиосессию
    ctx.onstatechange?.()
  })
  expect(status()).toBe('running')

  ctx.resume.mockClear()
  act(() => synth.last!.onend!())
  expect(ctx.resume).toHaveBeenCalledOnce()
})

it('если контекст не проснулся после речи — через секунду честное «звук выключен»', async () => {
  vi.useFakeTimers()
  const { synth } = stubSpeech()
  const { countVoice, status } = await load()
  act(tap)
  const ctx = FakeContext.instances[0]!
  ctx.resume.mockImplementation(() => new Promise<void>(() => {}))
  act(() => countVoice(3))
  act(() => {
    ctx.state = 'interrupted'
    ctx.onstatechange?.()
    synth.last!.onend!()
  })
  expect(status()).toBe('running')
  act(() => vi.advanceTimersByTime(1000))
  expect(status()).toBe('locked')
})
