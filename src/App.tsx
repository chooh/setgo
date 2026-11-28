import { useEffect, useState } from 'react'
import { Done } from './screens/Done'
import { Run } from './screens/Run'
import { Setup } from './screens/Setup'
import { ensureAudio, finishBeep, setSoundEnabled } from './sound'
import { usePersistent } from './storage'
import { DEFAULTS, build, type Block, type Settings } from './workout'

type Screen = { name: 'setup' } | { name: 'run'; blocks: Block[]; id: number } | { name: 'done'; total: number }

const parseSettings = (raw: string): Settings => ({ ...DEFAULTS, ...(JSON.parse(raw) as Partial<Settings>) })

export function App() {
  const [settings, setSettings] = usePersistent<Settings>('setgo-settings', DEFAULTS, parseSettings)
  const [sound, setSound] = usePersistent<'1' | '0'>('setgo-sound', '1', raw => (raw === '0' ? '0' : '1'))
  const [screen, setScreen] = useState<Screen>({ name: 'setup' })
  const soundOn = sound === '1'

  useEffect(() => setSoundEnabled(soundOn), [soundOn])

  const start = () => {
    // AudioContext можно запустить только из обработчика жеста.
    ensureAudio()
    const blocks = build(settings)
    if (blocks.length) setScreen({ name: 'run', blocks, id: Date.now() })
  }

  return (
    <div id="app">
      {screen.name === 'setup' && <Setup settings={settings} onChange={setSettings} onStart={start} />}
      {screen.name === 'run' && (
        <Run
          key={screen.id}
          settings={settings}
          blocks={screen.blocks}
          soundOn={soundOn}
          onToggleSound={() => setSound(soundOn ? '0' : '1')}
          onFinish={total => {
            finishBeep()
            setScreen({ name: 'done', total })
          }}
          onExit={() => setScreen({ name: 'setup' })}
        />
      )}
      {screen.name === 'done' && (
        <Done
          settings={settings}
          total={screen.total}
          onAgain={start}
          onBack={() => setScreen({ name: 'setup' })}
        />
      )}
    </div>
  )
}
