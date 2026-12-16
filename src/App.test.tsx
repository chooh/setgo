// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, onTestFinished, vi } from 'vitest'
import { App } from './App'

/** Название текущего блока и отсчёт на табло. */
const block = () => document.querySelector('.llabel')!.textContent
const clock = () => document.querySelector('.ltime .clock')!.textContent

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('setgo-lang', 'ru')
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'requestAnimationFrame', 'cancelAnimationFrame', 'performance', 'Date'] })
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
  vi.restoreAllMocks()
})

it('настройка → тренировка → завершение', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  expect(screen.getByText('04:00')).toBeTruthy() // 10 + 8×20 + 7×10
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ work: 20, rest: 10, cycles: 1 })

  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(block()).toBe('Подготовка')
  expect(document.querySelector('.linfo')!.textContent).toBe('Осталось04:00')

  act(() => vi.advanceTimersByTime(10_100))
  expect(block()).toBe('Работа')

  fireEvent.click(screen.getByRole('button', { name: 'Пауза' }))
  act(() => vi.advanceTimersByTime(60_000))
  expect(document.querySelector('.land.paused')).toBeTruthy()
  expect(clock()).toBe('20') // блок до минуты — только секунды
  expect(block()).toBe('Работа')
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
  expect(close.classList.contains('confirm')).toBe(true)
  expect(screen.getByText('Завершить?')).toBeTruthy()
  act(() => vi.advanceTimersByTime(3_000))
  expect(close.classList.contains('confirm')).toBe(false)
  fireEvent.click(close)
  fireEvent.click(close)
  expect(screen.getByRole('button', { name: 'Начать' })).toBeTruthy()
})

it('после перезапуска приложения тренировка продолжается с того же места', () => {
  const first = render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  act(() => vi.advanceTimersByTime(5_000))
  first.unmount() // iOS выгрузила приложение

  vi.setSystemTime(Date.now() + 20_000) // экран был заблокирован 20 секунд
  render(<App />)
  expect(block()).toBe('Работа') // 5 + 20 = 25 с: подготовка (10) позади, работа идёт 15-ю секунду
  expect(clock()).toBe('05')
})

it('тикающее время разложено по ячейкам фиксированной ширины', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const cells = () => [...document.querySelectorAll('.ltime .clock > span')].map(c => `${c.className}:${c.textContent}`)
  expect(cells()).toEqual(['dig:1', 'dig:0']) // подготовка 10 с — только секунды
  act(() => vi.advanceTimersByTime(10_000))
  expect(cells()).toEqual(['dig:4', 'dig:0']) // работа 40 с
})

it('отсчёт: минуты, пока блок длиннее минуты, последнюю минуту — только секунды', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ prep: 0, work: 90, rest: 0, rounds: 1, cycles: 1, cycleRest: 0 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(clock()).toBe('01:30')
  act(() => vi.advanceTimersByTime(30_000))
  expect(clock()).toBe('01:00')
  act(() => vi.advanceTimersByTime(1_000))
  expect(clock()).toBe('59')
})

it('блок ровно в минуту — сразу только секунды: «60»', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ prep: 0, work: 60, rest: 0, rounds: 1, cycles: 1, cycleRest: 0 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(clock()).toBe('60')
})

it('For Time: считает вверх, «Стоп» — итог с прошедшим временем', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'На время' }))
  expect(screen.getByRole('button', { name: 'На время' }).classList.contains('on')).toBe(true)
  expect(screen.queryByText('Раунды')).toBeNull()
  expect(document.querySelector('.fields')!.textContent).toContain('∞')
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ mode: 'up' })

  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(block()).toBe('Подготовка')
  expect(document.querySelector('.lnext')!.textContent).toBe('Работа')
  act(() => vi.advanceTimersByTime(10_100))
  expect(block()).toBe('Работа')
  expect(clock()).toBe('00:00')
  expect(document.querySelector('.linfo')).toBeNull()
  expect(document.querySelector('.lstat')).toBeNull()

  act(() => vi.advanceTimersByTime(75_000))
  expect(clock()).toBe('01:15')
  fireEvent.click(screen.getByRole('button', { name: 'Стоп' }))
  expect(screen.getByText('Готово!')).toBeTruthy()
  expect(document.querySelector('.donestats')!.textContent).toBe('01:15время')
})

it('For Time с лимитом сам останавливается на пределе', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ mode: 'up', prep: 0, cap: 30 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  act(() => vi.advanceTimersByTime(12_100))
  expect(clock()).toBe('12') // до минуты — только секунды
  expect(document.querySelector('.linfo')!.textContent).toBe('Осталось00:18')
  act(() => vi.advanceTimersByTime(20_000))
  expect(document.querySelector('.donestats')!.textContent).toBe('00:30время')
})

it('AMRAP: обратный отсчёт без раундов и циклов', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'AMRAP' }))
  expect(document.querySelector('.fields')!.textContent).toContain('10:00')
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  act(() => vi.advanceTimersByTime(10_100))
  expect(block()).toBe('Работа')
  expect(clock()).toBe('10:00')
  expect(document.querySelector('.lstat')).toBeNull()
  act(() => vi.advanceTimersByTime(600_000))
  expect(document.querySelector('.donestats')!.textContent).toBe('10:00время')
})

it('AMRAP помнит своё время, интервальный пресет возвращает интервалы', () => {
  render(<App />)
  const amrap = screen.getByRole('button', { name: 'AMRAP' })
  fireEvent.click(amrap)
  fireEvent.click(screen.getByRole('button', { name: 'Больше: Время' }))
  expect(amrap.classList.contains('on')).toBe(true) // горит и с изменённым временем
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  expect(amrap.classList.contains('on')).toBe(false)
  expect(screen.getByText('Раунды')).toBeTruthy()
  fireEvent.click(amrap)
  expect(document.querySelector('.fields')!.textContent).toContain('10:15')
})

/** Аудиосессия есть только в Safari 17+: с ней второй ряд «Фоном / Всегда». */
function withAudioSession() {
  Object.defineProperty(navigator, 'audioSession', { value: { type: 'auto' }, configurable: true })
  onTestFinished(() => void delete (navigator as { audioSession?: unknown }).audioSession)
}

const checked = (name: string) => screen.getByRole('radio', { name }).getAttribute('aria-checked')

it('звук: по умолчанию писк и «Фоном», выбор сохраняется', () => {
  withAudioSession()
  render(<App />)
  expect(checked('Писк')).toBe('true')
  expect(checked('Фоном')).toBe('true')
  fireEvent.click(screen.getByRole('radio', { name: 'Голос' }))
  fireEvent.click(screen.getByRole('radio', { name: 'Всегда' }))
  expect(checked('Голос')).toBe('true')
  expect(checked('Всегда')).toBe('true')
  expect(screen.getByText(/музыка из других приложений остановится/)).toBeTruthy()
  expect(localStorage.getItem('setgo-sound')).toBe('voice')
  expect(localStorage.getItem('setgo-sound-session')).toBe('playback')

  // Без звука выбирать, как он звучит, незачем.
  fireEvent.click(screen.getByRole('radio', { name: 'Без звука' }))
  expect(screen.queryByRole('radiogroup', { name: 'Режим звука' })).toBeNull()
  expect(screen.getByText('Сигналов не будет.')).toBeTruthy()
})

it('звук без аудиосессии: только что звучит, без «Фоном / Всегда»', () => {
  render(<App />)
  const sound = within(screen.getByRole('radiogroup', { name: 'Звук' }))
  expect(sound.getAllByRole('radio').map(r => r.textContent)).toEqual(['Без звука', 'Писк', 'Голос'])
  expect(screen.queryByRole('radiogroup', { name: 'Режим звука' })).toBeNull()
  expect(screen.getByText(/громкость медиа/)).toBeTruthy()
})

it('старый режим «Всегда» становится писком с сессией «Всегда»', () => {
  withAudioSession()
  localStorage.setItem('setgo-sound', 'playback')
  render(<App />)
  expect(checked('Писк')).toBe('true')
  expect(checked('Всегда')).toBe('true')
  expect(localStorage.getItem('setgo-sound')).toBe('beep')
  expect(localStorage.getItem('setgo-sound-session')).toBe('playback')
})

it('кнопка звука на тренировке возвращает последний звук', () => {
  localStorage.setItem('setgo-sound', 'voice')
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  fireEvent.click(screen.getByRole('button', { name: 'Выключить звук' }))
  expect(localStorage.getItem('setgo-sound')).toBe('off')
  fireEvent.click(screen.getByRole('button', { name: 'Включить звук' }))
  expect(localStorage.getItem('setgo-sound')).toBe('voice')
})

it('табло: назад, пауза, вперёд и звук', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(screen.getByRole('heading', { name: 'Подготовка' })).toBeTruthy()
  expect(document.querySelector('.linfo')!.textContent).toBe('Осталось04:00')
  expect(document.querySelector('.lnext')!.textContent).toBe('Работа: 00:20')
  expect(document.querySelector('.lremain')!.textContent).toBe('Осталось 04:00')

  fireEvent.click(screen.getByRole('button', { name: 'Следующий блок' }))
  expect(screen.getByRole('heading', { name: 'Работа' })).toBeTruthy()
  expect(document.querySelector('.lnext')!.textContent).toBe('Отдых: 00:10')

  // «Назад» позже 2 секунд — к началу текущего блока, сразу после — на предыдущий.
  act(() => vi.advanceTimersByTime(5_000))
  expect(clock()).toBe('15')
  fireEvent.click(screen.getByRole('button', { name: 'Предыдущий блок' }))
  expect(clock()).toBe('20')
  fireEvent.click(screen.getByRole('button', { name: 'Предыдущий блок' }))
  expect(screen.getByRole('heading', { name: 'Подготовка' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Пауза' }))
  expect(screen.getByRole('button', { name: 'Продолжить' })).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Выключить звук' }))
  expect(screen.getByRole('button', { name: 'Включить звук' })).toBeTruthy()
  expect(localStorage.getItem('setgo-sound')).toBe('off')
})

it('смена языка переводит интерфейс и табло', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Язык: Русский' }))
  fireEvent.click(screen.getByRole('option', { name: /Română/ }))
  expect(document.documentElement.lang).toBe('ro')
  expect(screen.getByText('Pregătire')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Începe' }))
  expect(block()).toBe('Pregătire')
  expect(screen.getByText('Urmează')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Blocul următor' })).toBeTruthy()
})

it('без сохранённого выбора язык берётся из браузера', () => {
  localStorage.removeItem('setgo-lang')
  vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['de-AT', 'en'])
  render(<App />)
  expect(screen.getByRole('button', { name: 'Starten' })).toBeTruthy()
  expect(document.title).toBe('SetGo — Intervall-Timer')
})

/** Жесты на отсчёте. click браузер присылает только после тапа — его шлём отдельно. */
function gestures() {
  const time = document.querySelector('.ltime')!
  const at = (x: number, y = 200) => ({ isPrimary: true, button: 0, pointerId: 1, clientX: 200 + x, clientY: y })
  return {
    tap: () => fireEvent.click(time),
    /** Взмах на dx (и dy) за ms миллисекунд. */
    swipe: (dx: number, ms = 80, dy = 0) => {
      fireEvent.pointerDown(time, at(0))
      act(() => vi.advanceTimersByTime(ms))
      fireEvent.pointerUp(time, at(dx, 200 + dy))
    },
    at,
    time,
  }
}
const paused = () => !!document.querySelector('.land.paused')

it('тап по отсчёту — пауза, свайпы — соседние блоки', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const { tap, swipe, at, time } = gestures()

  tap()
  expect(paused()).toBe(true)
  tap()
  expect(paused()).toBe(false)

  swipe(-120)
  expect(block()).toBe('Работа')
  // Если палец отпустили на табло, после свайпа может прийти и click — он не тап.
  fireEvent.click(time)
  expect(paused()).toBe(false)
  swipe(-120)
  expect(block()).toBe('Отдых')
  swipe(120)
  expect(block()).toBe('Работа')
  swipe(-60, 80, 120) // вертикальный — не свайп
  expect(block()).toBe('Работа')

  // Медленное перетаскивание — не свайп.
  fireEvent.pointerDown(time, at(0))
  for (let x = -10; x >= -120; x -= 10) {
    act(() => vi.advanceTimersByTime(100))
    fireEvent.pointerMove(time, at(x))
  }
  fireEvent.pointerUp(time, at(-120))
  expect(block()).toBe('Работа')

  // Палец постоял, потом взмах: скорость меряется в конце жеста.
  fireEvent.pointerDown(time, at(0))
  act(() => vi.advanceTimersByTime(1000))
  fireEvent.pointerMove(time, at(-5))
  act(() => vi.advanceTimersByTime(60))
  fireEvent.pointerUp(time, at(-80))
  expect(block()).toBe('Отдых')
  expect(paused()).toBe(false) // ни один жест не поставил паузу
})

it('отмена касания второго пальца не сбивает свайп первого', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const { at, time } = gestures()
  fireEvent.pointerDown(time, at(0))
  fireEvent.pointerCancel(time, { pointerId: 2 })
  act(() => vi.advanceTimersByTime(80))
  fireEvent.pointerUp(time, at(-120))
  expect(block()).toBe('Работа')
})

it('в последнем блоке свайп вперёд не завершает тренировку', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ prep: 0, work: 30, rest: 0, rounds: 1, cycles: 1, cycleRest: 0 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  gestures().swipe(-120)
  expect(block()).toBe('Работа')
  fireEvent.click(screen.getByRole('button', { name: 'Следующий блок' }))
  expect(screen.getByText('Готово!')).toBeTruthy()
})

it('подсказка «коснитесь экрана»: первый тап по табло её чинит, паузу не ставит', async () => {
  // Запрет гаснуть экрану не дают (например, iOS в энергосбережении).
  Object.defineProperty(navigator, 'wakeLock', { value: { request: () => Promise.reject(new Error('denied')) }, configurable: true })
  onTestFinished(() => void delete (navigator as { wakeLock?: unknown }).wakeLock)
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  await act(async () => {})
  expect(screen.getByText('Экран может погаснуть — коснитесь экрана')).toBeTruthy()

  const { tap } = gestures()
  tap()
  expect(paused()).toBe(false)
  await act(async () => {})
  // Не помогло — подсказка осталась, но дальше тап снова ставит паузу.
  expect(screen.getByText('Экран может погаснуть — коснитесь экрана')).toBeTruthy()
  tap()
  expect(paused()).toBe(true)
})

it('в AMRAP и For Time свайп и стрелка назад не обнуляют основной блок, кнопка — обнуляет', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ mode: 'up', prep: 0, cap: 0 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  act(() => vi.advanceTimersByTime(8_000))
  expect(clock()).toBe('00:08')
  gestures().swipe(120)
  expect(clock()).toBe('00:08')
  fireEvent.keyDown(document, { code: 'ArrowLeft' })
  expect(clock()).toBe('00:08')
  fireEvent.keyDown(document, { code: 'ArrowRight' })
  expect(block()).toBe('Работа') // и стрелка вперёд в последнем блоке не завершает
  fireEvent.click(screen.getByRole('button', { name: 'Предыдущий блок' }))
  expect(clock()).toBe('00:00')
})

it('неизвестный режим в хранилище — интервалы, а не белый экран', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ mode: 'whatever', work: 30 }))
  render(<App />)
  expect(screen.getByText('Раунды')).toBeTruthy()
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ mode: 'intervals', work: 30 })
})

it('AMRAP: в основном блоке «Стоп» — итог с прошедшим временем', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ mode: 'down', prep: 5, countdown: 600 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  expect(screen.getByRole('button', { name: 'Следующий блок' })).toBeTruthy() // в подготовке — «вперёд»
  act(() => vi.advanceTimersByTime(5_000 + 240_000))
  fireEvent.click(screen.getByRole('button', { name: 'Стоп' }))
  expect(document.querySelector('.donestats')!.textContent).toBe('04:00время')
})

it('For Time без лимита сам заканчивается на 99:59 — больше табло не вмещает', () => {
  localStorage.setItem('setgo-settings', JSON.stringify({ mode: 'up', prep: 0, cap: 0 }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  act(() => vi.advanceTimersByTime(99 * 60_000))
  expect(clock()).toBe('99:00')
  act(() => vi.advanceTimersByTime(60_000))
  expect(document.querySelector('.donestats')!.textContent).toBe('99:59время')
})

it('время вводится с клавиатуры: цифры справа, первая заменяет прежнее значение', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Табата' }))
  const work = screen.getByRole('textbox', { name: 'Работа' }) as HTMLInputElement
  expect(work.value).toBe('00:20')

  fireEvent.focus(work)
  fireEvent.change(work, { target: { value: '00:201' } })
  expect(work.value).toBe('00:01')
  fireEvent.change(work, { target: { value: '00:013' } })
  fireEvent.change(work, { target: { value: '00:130' } })
  expect(work.value).toBe('01:30')
  fireEvent.blur(work)
  expect(work.value).toBe('01:30')
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ work: 90 })

  // Escape — отмена.
  fireEvent.focus(work)
  fireEvent.change(work, { target: { value: '01:305' } })
  fireEvent.keyDown(work, { key: 'Escape' })
  fireEvent.blur(work)
  expect(work.value).toBe('01:30')

  // Стёртые до конца цифры возвращают прежнее значение, а не минимум.
  fireEvent.focus(work)
  fireEvent.change(work, { target: { value: '01:307' } })
  expect(work.value).toBe('00:07')
  fireEvent.change(work, { target: { value: '00:0' } })
  expect(work.value).toBe('01:30')
  fireEvent.blur(work)
  expect(work.value).toBe('01:30')
  expect(work.closest('.field')!.classList.contains('nope')).toBe(false)
})

it('± при открытой клавиатуре отменяет черновик: уход с поля его не записывает', () => {
  render(<App />)
  const rounds = screen.getByRole('textbox', { name: 'Раунды' }) as HTMLInputElement
  fireEvent.focus(rounds)
  fireEvent.change(rounds, { target: { value: '81' } })
  fireEvent.change(rounds, { target: { value: '12' } })
  expect(rounds.value).toBe('12')
  fireEvent.click(screen.getByRole('button', { name: 'Больше: Раунды' }))
  expect(rounds.value).toBe('9')
  fireEvent.blur(rounds)
  expect(rounds.value).toBe('9')
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ rounds: 9 })
})

it('нули в начале не теряют ввод: 0, 0, 5 — 00:05', () => {
  render(<App />)
  const work = screen.getByRole('textbox', { name: 'Работа' }) as HTMLInputElement
  fireEvent.focus(work)
  fireEvent.change(work, { target: { value: '00:400' } })
  expect(work.value).toBe('00:00')
  fireEvent.change(work, { target: { value: '00:000' } })
  expect(work.value).toBe('00:00')
  fireEvent.change(work, { target: { value: '00:005' } })
  fireEvent.blur(work)
  expect(work.value).toBe('00:05')
})

it('введённое за пределом встаёт на предел, строка качает головой', () => {
  render(<App />)
  const rounds = screen.getByRole('textbox', { name: 'Раунды' }) as HTMLInputElement
  fireEvent.focus(rounds)
  fireEvent.change(rounds, { target: { value: '899' } })
  expect(rounds.value).toBe('99')
  fireEvent.blur(rounds)
  expect(rounds.value).toBe('50')
  expect(rounds.closest('.field')!.classList.contains('nope')).toBe(true)
})

it('«Свободный»: текст вместо настроек, с ошибками «Начать» недоступна, на табло — названия упражнений', () => {
  // Пустой текст в хранилище (так сохраняла прошлая версия) — пример.
  localStorage.setItem('setgo-settings', JSON.stringify({ workout: '' }))
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Свободный' }))
  const text = screen.getByRole('textbox', { name: 'Текст тренировки' }) as HTMLTextAreaElement
  const start = screen.getByRole('button', { name: 'Начать' }) as HTMLButtonElement
  expect(screen.queryByRole('textbox', { name: 'Работа' })).toBeNull()
  expect(screen.queryByRole('textbox', { name: 'Подготовка' })).toBeNull() // она в тексте
  // Над полем — ссылка на описание формата, в новой вкладке.
  const guide = screen.getByRole('link', { name: 'Описание формата' }) as HTMLAnchorElement
  expect(guide.href).toBe('https://github.com/chooh/setgo/blob/main/workout-format.md')
  expect(guide.target).toBe('_blank')
  // Сразу пример, который можно начать.
  expect(text.value).toContain('- 00:40 Plank')
  expect(start.disabled).toBe(false)

  // Пустое поле — подсказка словами, без сообщений об ошибках, «Начать» недоступна.
  fireEvent.change(text, { target: { value: '' } })
  expect(text.placeholder).toBe('Вставьте сюда текст тренировки в формате SetGo')
  expect(start.disabled).toBe(true)
  expect(document.querySelector('.werrors')).toBeNull()

  fireEvent.change(text, { target: { value: '## A x2\n- 1:30 Plank' } })
  expect(start.disabled).toBe(true)
  expect(screen.getByText('Строка 2: объём — повторения (15) или время мм:сс (00:50)')).toBeTruthy()

  fireEvent.change(text, { target: { value: 'prep: 00:10\n## A x2\n- 00:30 Plank\n- 15 Squats\n  rest: 01:00' } })
  expect(start.disabled).toBe(false)
  expect(document.querySelector('.werrors')).toBeNull()
  expect(JSON.parse(localStorage.getItem('setgo-settings')!)).toMatchObject({ mode: 'workout' })

  fireEvent.click(start)
  expect(block()).toBe('Подготовка')
  expect(document.querySelector('.lnext')!.textContent).toBe('Plank: 00:30')
  act(() => vi.advanceTimersByTime(10_100))
  expect(block()).toBe('Plank')
  expect(document.querySelector('.lnext')!.textContent).toBe('Squats × 15')
  // Повторения: вместо отсчёта их число, ждёт «вперёд».
  act(() => vi.advanceTimersByTime(30_000 + 5 * 60_000))
  expect(block()).toBe('Squats')
  expect(document.querySelector('.lreps')!.textContent).toBe('15повторений')
  fireEvent.click(screen.getByRole('button', { name: 'Следующий блок' }))
  expect(block()).toBe('Отдых')
})

it('стороны: под названием «Левая рука», потом «Правая рука»; alt — «Попеременно»', () => {
  localStorage.setItem(
    'setgo-settings',
    JSON.stringify({ mode: 'workout', workout: '## A\n- 00:20/arm Plank\n- 21 alt Lunge\n- 3/leg Kick' }),
  )
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const sub = () => document.querySelector('.lsub')?.textContent
  expect([block(), sub()]).toEqual(['Plank', 'Левая рука'])
  act(() => vi.advanceTimersByTime(20_100))
  expect([block(), sub()]).toEqual(['Plank', 'Правая рука'])
  act(() => vi.advanceTimersByTime(20_000))
  expect([block(), sub()]).toEqual(['Lunge', 'Попеременно'])
  expect(document.querySelector('.lreps')!.textContent).toBe('21повторение')
  fireEvent.click(screen.getByRole('button', { name: 'Следующий блок' }))
  expect([block(), sub()]).toEqual(['Kick', 'Левая нога'])
  expect(document.querySelector('.lreps')!.textContent).toBe('3повторения')
})

it('«Свободный»: на повторениях и отдыхе «сколько нужно» тап — «Готово», пауза — кнопкой в шапке', () => {
  localStorage.setItem(
    'setgo-settings',
    JSON.stringify({ mode: 'workout', workout: '## A\n- 15 Squats\n  rest: free\n- 00:20 Plank' }),
  )
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const time = document.querySelector('.ltime')!
  expect(block()).toBe('Squats')
  // Сам не заканчивается и через 99:59.
  act(() => vi.advanceTimersByTime(101 * 60_000))
  expect(block()).toBe('Squats')
  // Тап по числу повторений — «Готово», а не пауза.
  fireEvent.click(time)
  expect([block(), paused()]).toEqual(['Отдых', false])
  // Пауза — кнопкой в шапке; на паузе тап только снимает её.
  fireEvent.click(screen.getByRole('button', { name: 'Пауза' }))
  fireEvent.click(time)
  expect([block(), paused()]).toEqual(['Отдых', false])
  // «Назад» к повторениям — сколько бы ни прошло: случайное «Готово» легко отменить.
  act(() => vi.advanceTimersByTime(60_000))
  fireEvent.click(screen.getByRole('button', { name: 'Предыдущий блок' }))
  expect(block()).toBe('Squats')
  // Кнопка «Готово» — дальше даже с паузы, и паузу снимает.
  fireEvent.click(screen.getByRole('button', { name: 'Пауза' }))
  fireEvent.click(screen.getByRole('button', { name: 'Готово' }))
  expect([block(), paused()]).toEqual(['Отдых', false])
  fireEvent.click(screen.getByRole('button', { name: 'Вперёд' }))
  expect(block()).toBe('Plank')
  // У отсчёта кнопки нет, тап — снова пауза.
  expect(screen.queryByRole('button', { name: 'Готово' })).toBeNull()
  fireEvent.click(time)
  expect([block(), paused()]).toEqual(['Plank', true])
})

it('отдых диапазоном: отсчёт сначала до минимума, потом «Можно идти» и отсчёт до максимума', () => {
  localStorage.setItem(
    'setgo-settings',
    JSON.stringify({ mode: 'workout', workout: '## A\n- 00:10 Plank\n  rest: 01:30-02:00\n- 00:20 Plank' }),
  )
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  act(() => vi.advanceTimersByTime(10_100))
  expect(block()).toBe('Отдых')
  expect(clock()).toBe('01:30')
  expect(document.querySelector('.lsub')).toBeNull()
  act(() => vi.advanceTimersByTime(88_000))
  expect(clock()).toBe('02')
  expect(document.querySelector('.flash')).not.toBeNull() // 3-2-1 видно, а не только слышно
  act(() => vi.advanceTimersByTime(2_000))
  expect(document.querySelector('.lsub')!.textContent).toBe('Можно идти')
  expect(clock()).toBe('30')
  act(() => vi.advanceTimersByTime(30_000))
  expect(block()).toBe('Plank')
})

it('For Time: ноль в лимите — без предела', () => {
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'На время' }))
  const cap = screen.getByRole('textbox', { name: 'Лимит' }) as HTMLInputElement
  fireEvent.focus(cap)
  fireEvent.change(cap, { target: { value: '∞5' } })
  fireEvent.blur(cap)
  expect(cap.value).toBe('00:05')
  fireEvent.focus(cap)
  fireEvent.change(cap, { target: { value: '00:050' } })
  expect(cap.value).toBe('00:00')
  fireEvent.blur(cap)
  expect(cap.value).toBe('∞')
})

it('«Свободный»: синий — раунд блока (x2), жёлтый — блок буквами из последней', () => {
  localStorage.setItem(
    'setgo-settings',
    JSON.stringify({ mode: 'workout', workout: '## A x2\n- 10 Squats\n- 5 Jumps\n## B\n- 8 Rows' }),
  )
  render(<App />)
  fireEvent.click(screen.getByRole('button', { name: 'Начать' }))
  const stats = () => [...document.querySelectorAll('.lstat')].map(e => e.textContent)
  const next = () => fireEvent.click(screen.getByRole('button', { name: 'Следующий блок' }))
  expect([block(), ...stats()]).toEqual(['Squats', '1/2', 'A/B'])
  next()
  expect([block(), ...stats()]).toEqual(['Jumps', '1/2', 'A/B'])
  next()
  expect([block(), ...stats()]).toEqual(['Squats', '2/2', 'A/B'])
  next()
  next()
  expect([block(), ...stats()]).toEqual(['Rows', '1/1', 'B/B'])
})
