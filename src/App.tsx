import { useEffect, useState } from 'react'
import { Done } from './screens/Done'
import { Run } from './screens/Run'
import { Setup } from './screens/Setup'
import { clearRun, loadRun, saveRun } from './savedRun'
import { ensureAudio, finishBeep, setSoundEnabled, testBeep } from './sound'
import { usePersistent } from './storage'
import { WorkoutTimer } from './timer'
import { keepScreenOn } from './wakeLock'
import { DEFAULTS, build, type Settings } from './workout'

/** У тренировки и итога свои settings: те, с которыми тренировка запущена. */
type Screen =
  | { name: 'setup' }
  | { name: 'run'; settings: Settings; timer: WorkoutTimer; id: number }
  | { name: 'done'; settings: Settings; total: number }

const parseSettings = (raw: string): Settings => ({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) })

export function App() {
  const [settings, setSettings] = usePersistent<Settings>('setgo-settings', DEFAULTS, parseSettings)
  const [sound, setSound] = usePersistent<'1' | '0'>('setgo-sound', '1', raw => (raw === '0' ? '0' : '1'))
  // Приложение могло быть перезапущено посреди тренировки — продолжаем её.
  const [screen, setScreen] = useState<Screen>(() => {
    const restored = loadRun(Date.now())
    return restored?.name === 'run' ? { ...restored, id: Date.now() } : (restored ?? { name: 'setup' })
  })
  const soundOn = sound === '1'

  useEffect(() => setSoundEnabled(soundOn), [soundOn])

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
    <div id="app">
      {screen.name === 'setup' && <Setup settings={settings} onChange={setSettings} onStart={start} />}
      {screen.name === 'run' && (
        <Run
          key={screen.id}
          settings={screen.settings}
          timer={screen.timer}
          soundOn={soundOn}
          onToggleSound={() => {
            setSound(soundOn ? '0' : '1')
            if (!soundOn) {
              setSoundEnabled(true)
              testBeep()
            }
          }}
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
  )
}
