import { useEffect, useRef, useState } from 'react'
import { LangProvider } from './i18n'
import { Done } from './screens/Done'
import { Run } from './screens/Run'
import { Setup } from './screens/Setup'
import { blockPhrase } from './announce'
import { clearRun, loadRun, saveRun } from './savedRun'
import { announce, ensureAudio, finishBeep, setSoundKind, setSoundSession, testSound, type SoundKind, type SoundSession } from './sound'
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
// Раньше в setgo-sound хранился один режим: 'off' | 'ambient' | 'playback'. Со звуком — значит, писк.
const parseSoundKind = (raw: string): SoundKind => (raw === 'off' || raw === 'voice' ? raw : 'beep')
const parseSoundSession = (raw: string): SoundSession => (raw === 'playback' ? raw : 'ambient')

/** Сессия до появления setgo-sound-session: «Всегда» было значением setgo-sound. */
function oldSoundSession(): SoundSession {
  try {
    return localStorage.getItem('setgo-sound') === 'playback' ? 'playback' : 'ambient'
  } catch {
    return 'ambient'
  }
}

export function App() {
  const [settings, setSettings] = usePersistent<Settings>('setgo-settings', DEFAULTS, parseSettings)
  const [sound, setSound] = usePersistent<SoundKind>('setgo-sound', 'beep', parseSoundKind)
  const [session, setSession] = usePersistent<SoundSession>('setgo-sound-session', oldSoundSession(), parseSoundSession)
  // Кнопка звука на экране тренировки возвращает последний звук: писк или голос.
  const lastAudible = useRef<SoundKind>(sound === 'off' ? 'beep' : sound)
  // Приложение могло быть перезапущено посреди тренировки — продолжаем её.
  const [screen, setScreen] = useState<Screen>(() => {
    const restored = loadRun(Date.now())
    return restored?.name === 'run' ? { ...restored, id: Date.now() } : (restored ?? { name: 'setup' })
  })
  const update = useAppUpdate()
  useEffect(() => setSoundKind(sound), [sound])
  useEffect(() => setSoundSession(session), [session])

  const changeSound = (k: SoundKind) => {
    setSound(k)
    // Сразу, а не в эффекте: образец должен прозвучать в этом же жесте.
    setSoundKind(k)
    if (k !== 'off') {
      lastAudible.current = k
      testSound()
    }
  }

  const changeSession = (s: SoundSession) => {
    setSession(s)
    setSoundSession(s)
    testSound()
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
    // Первый блок голосом — здесь, в тапе «Начать»: эффект экрана тренировки в StrictMode
    // срабатывает дважды, а после перезапуска приложения посреди тренировки сказал бы
    // о блоке, который давно идёт.
    announce(blockPhrase(blocks, 0))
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
            session={session}
            onSession={changeSession}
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
