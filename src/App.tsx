import { useEffect, useRef, useState } from 'react'
import { LangProvider } from './i18n'
import { Done } from './screens/Done'
import { Run } from './screens/Run'
import { Setup } from './screens/Setup'
import { clearRun, loadRun, saveRun } from './savedRun'
import { ensureAudio, finishBeep, setSoundMode, testBeep, type SoundMode } from './sound'
import { usePersistent } from './storage'
import { WorkoutTimer } from './timer'
import { useAppUpdate } from './update'
import { keepScreenOn } from './wakeLock'
import { DEFAULTS, build, normalizeSettings, type Settings } from './workout'

/** У тренировки и итога свои settings: те, с которыми тренировка запущена. */
type Screen =
  | { name: 'setup' }
  | { name: 'run'; settings: Settings; timer: WorkoutTimer; id: number }
  | { name: 'done'; settings: Settings; total: number }

const parseSettings = (raw: string): Settings => normalizeSettings(JSON.parse(raw) as Partial<Settings>)
const parseSoundMode = (raw: string): SoundMode => (raw === 'off' || raw === 'playback' ? raw : 'ambient')

export function App() {
  const [settings, setSettings] = usePersistent<Settings>('setgo-settings', DEFAULTS, parseSettings)
  const [sound, setSound] = usePersistent<SoundMode>('setgo-sound', 'ambient', parseSoundMode)
  // Кнопка звука на экране тренировки возвращает последний режим со звуком.
  const lastAudible = useRef<SoundMode>(sound === 'off' ? 'ambient' : sound)
  // Приложение могло быть перезапущено посреди тренировки — продолжаем её.
  const [screen, setScreen] = useState<Screen>(() => {
    const restored = loadRun(Date.now())
    return restored?.name === 'run' ? { ...restored, id: Date.now() } : (restored ?? { name: 'setup' })
  })
  const update = useAppUpdate()
  useEffect(() => setSoundMode(sound), [sound])

  const changeSound = (m: SoundMode) => {
    setSound(m)
    // Сразу, а не в эффекте: проверочный сигнал должен прозвучать в этом же жесте.
    setSoundMode(m)
    if (m !== 'off') {
      lastAudible.current = m
      testBeep()
    }
  }

  const start = () => {
    // AudioContext можно запустить только из обработчика жеста.
    // И запрет гаснуть экрану — WebKit может требовать для него жест.
    ensureAudio()
    const blocks = build(settings)
    if (!blocks.length) return
    keepScreenOn(true)
    const timer = new WorkoutTimer(blocks)
    timer.start(Date.now())
    saveRun(settings, timer)
    setScreen({ name: 'run', settings, timer, id: Date.now() })
  }

  return (
    <LangProvider>
      <div id="app">
        {screen.name === 'setup' && (
          <Setup
            settings={settings}
            onChange={setSettings}
            onStart={start}
            sound={sound}
            onSound={changeSound}
            onUpdate={update.ready ? update.apply : undefined}
          />
        )}
        {screen.name === 'run' && (
          <Run
            key={screen.id}
            settings={screen.settings}
            timer={screen.timer}
            soundOn={sound !== 'off'}
            onToggleSound={() => changeSound(sound === 'off' ? lastAudible.current : 'off')}
            onChange={() => saveRun(screen.settings, screen.timer)}
            onFinish={total => {
              clearRun()
              finishBeep()
              setScreen({ name: 'done', settings: screen.settings, total })
            }}
            onExit={() => {
              clearRun()
              setScreen({ name: 'setup' })
            }}
          />
        )}
        {screen.name === 'done' && (
          <Done
            settings={screen.settings}
            total={screen.total}
            onAgain={start}
            onBack={() => setScreen({ name: 'setup' })}
          />
        )}
      </div>
    </LangProvider>
  )
}
