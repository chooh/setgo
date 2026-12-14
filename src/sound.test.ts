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
  currentTime = 0
  destination = {}
  createOscillator() {
    return { frequency: {}, connect() {}, start() {}, stop() {} }
  }
  createGain() {
    return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }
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
  vi.stubGlobal('navigator', { audioSession: session, userAgent: '' })
  const { setSoundMode } = await import('./sound')
  setSoundMode('playback')
  expect(session.type).toBe('playback')
  setSoundMode('ambient')
  expect(session.type).toBe('ambient')
  setSoundMode('off')
  expect(session.type).toBe('ambient')
})

type FakeUtterance = { text: string; onstart: (() => void) | null; onend: (() => void) | null }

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
      onstart: (() => void) | null = null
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

it('перед отсчётом речь разогревается беззвучно', async () => {
  const { said, synth } = stubSpeech()
  const { warmVoice, setSoundMode } = await import('./sound')
  warmVoice()
  expect(said).toHaveLength(1)
  expect((synth.last as unknown as { volume: number }).volume).toBe(0)

  setSoundMode('off')
  warmVoice()
  expect(said).toHaveLength(1)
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

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1'
const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36'
const stubUA = (ua: string) => vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(ua)

it('на iOS не обрывает предыдущую фразу, даже если речь «звучит», — ставит в очередь', async () => {
  stubUA(IPHONE)
  const { said, synth } = stubSpeech()
  const { countVoice, changeVoice } = await import('./sound')
  synth.speaking = true // на iOS бывает true и после конца фразы
  countVoice(2)
  countVoice(1)
  changeVoice('work')
  expect(synth.cancel).not.toHaveBeenCalled()
  expect(said).toEqual(['2', '1', 'Work'])
})

/** Речь сказала фразу и забрала аудиосессию: контекст прерван. */
async function afterSpeech() {
  const { synth } = stubSpeech()
  const sound = await load()
  act(tap)
  const ctx = FakeContext.instances[0]!
  act(() => {
    sound.countVoice(3)
    synth.last!.onstart!()
    ctx.state = 'interrupted'
    ctx.onstatechange?.()
    synth.last!.onend!()
  })
  ctx.resume.mockClear()
  return { ...sound, ctx }
}

it('контекст, прерванный речью, не будится ни после фразы, ни тапом — иначе речь зависнет', async () => {
  const { status, ctx } = await afterSpeech()
  expect(status()).toBe('running') // звук у речи — подсказки «звук выключен» нет
  act(tap)
  expect(ctx.resume).not.toHaveBeenCalled()
})

it('сигнал будит контекст, уснувший после речи; дальше статус — снова по контексту', async () => {
  const { status, ctx, finishBeep } = await afterSpeech()
  await act(async () => finishBeep())
  expect(ctx.resume).toHaveBeenCalledOnce()
  expect(ctx.state).toBe('running')

  act(() => {
    ctx.state = 'interrupted' // звонок
    ctx.onstatechange?.()
  })
  expect(status()).toBe('locked')
})

it('на Android обрывает недоговорённую фразу — иначе голос отстаёт от табло', async () => {
  stubUA(ANDROID)
  const { said, synth } = stubSpeech()
  const { countVoice, changeVoice } = await import('./sound')
  countVoice(3)
  expect(synth.cancel).not.toHaveBeenCalled()
  countVoice(2) // «3» ещё звучит: движок дописал к слову тишину
  expect(synth.cancel).toHaveBeenCalledOnce()
  synth.last!.onend!()
  changeVoice('work') // «2» договорено — обрывать нечего
  expect(synth.cancel).toHaveBeenCalledOnce()
  expect(said).toEqual(['3', '2', 'Work'])
})

it('разогрев не обрывает недоговорённую фразу: в коротком блоке он совпадает с «Rest»', async () => {
  stubUA(ANDROID)
  const { said, synth } = stubSpeech()
  const { changeVoice, warmVoice } = await import('./sound')
  changeVoice('rest')
  warmVoice()
  expect(synth.cancel).not.toHaveBeenCalled()
  expect(said).toEqual(['Rest'])

  synth.last!.onend!()
  warmVoice() // «Rest» договорено — разогреваем
  expect(said).toEqual(['Rest', 'Ready'])
})

it('зависшую очередь (нет start и end дольше 2,5 с) сбрасывает и говорит дальше', async () => {
  vi.useFakeTimers()
  stubUA(IPHONE)
  const { said, synth } = stubSpeech()
  const { countVoice } = await import('./sound')
  countVoice(3) // на iOS повисла: ни start, ни end
  vi.advanceTimersByTime(1000)
  countVoice(2)
  expect(synth.cancel).not.toHaveBeenCalled()
  vi.advanceTimersByTime(2000)
  countVoice(1)
  expect(synth.cancel).toHaveBeenCalledOnce()
  vi.advanceTimersByTime(100)
  expect(said).toEqual(['3', '2', '1'])
})
