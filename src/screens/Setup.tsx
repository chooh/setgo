import { useEffect, useRef, type Dispatch, type SetStateAction } from 'react'
import { InstallButton } from '../InstallButton'
import type { SoundMode } from '../sound'
import { COLORS, FIELDS, PRESETS, build, fmt, matchesPreset, stepped, totalSeconds, type Field, type Settings } from '../workout'

type Props = {
  settings: Settings
  onChange: Dispatch<SetStateAction<Settings>>
  onStart: () => void
  sound: SoundMode
  onSound: (m: SoundMode) => void
  /** Есть скачанная новая версия — показать «Обновить». */
  onUpdate?: () => void
}

const SOUND_MODES: { k: SoundMode; label: string; note: string }[] = [
  { k: 'off', label: 'Без звука', note: 'Сигналов не будет.' },
  { k: 'ambient', label: 'Фоновые', note: 'Смешиваются с музыкой из других приложений. В беззвучном режиме не слышно.' },
  { k: 'playback', label: 'Всегда', note: 'Слышно и в беззвучном режиме, но музыка из других приложений остановится.' },
]

export function Setup({ settings, onChange, onStart, sound, onSound, onUpdate }: Props) {
  const blocks = build(settings)
  const change = (f: Field, dir: 1 | -1) => onChange(s => ({ ...s, [f.k]: stepped(f, s[f.k], dir) }))

  return (
    <section className="screen" id="setup" aria-label="Настройка тренировки">
      {onUpdate && (
        <div className="update" role="status">
          <span>Доступна новая версия</span>
          <button className="chip on" onClick={onUpdate}>
            Обновить
          </button>
        </div>
      )}
      <div className="top">
        <div className="logo">
          Set<b>Go</b>
          <i className="tri" aria-hidden="true" />
        </div>
        <InstallButton />
      </div>
      <p className="tagline">Ready. SetGo.</p>

      <div className="presets">
        {PRESETS.map(p => (
          <button
            key={p.name}
            className={'chip' + (matchesPreset(settings, p.v) ? ' on' : '')}
            onClick={() => onChange(s => ({ ...s, ...p.v }))}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="preview" aria-hidden="true">
        {blocks.map((b, i) => (
          <span key={i} style={{ flex: b.d, background: COLORS[b.t] }} />
        ))}
      </div>

      <div className="fields">
        {FIELDS.map(f => (
          <div key={f.k} className={'field' + (f.k === 'cycleRest' && settings.cycles < 2 ? ' off' : '')}>
            <span
              className={'dot' + (f.type === 'count' ? ' count' : '')}
              style={f.color ? { background: f.color } : undefined}
            />
            <span className="flabel">{f.label}</span>
            <StepButton label={`Меньше: ${f.label}`} onStep={() => change(f, -1)}>
              −
            </StepButton>
            <output aria-live="polite">{f.type === 'time' ? fmt(settings[f.k]) : settings[f.k]}</output>
            <StepButton label={`Больше: ${f.label}`} onStep={() => change(f, 1)}>
              +
            </StepButton>
          </div>
        ))}
      </div>

      <div className="summary">
        <span>Всего блоков: {blocks.length}</span>
        <strong>{fmt(totalSeconds(blocks))}</strong>
      </div>
      <div className="sound">
        <span className="flabel" id="sound-label">
          Звук
        </span>
        <div className="sound-modes" role="radiogroup" aria-labelledby="sound-label">
          {SOUND_MODES.map(m => (
            <button
              key={m.k}
              role="radio"
              aria-checked={sound === m.k}
              className={'chip' + (sound === m.k ? ' on' : '')}
              onClick={() => onSound(m.k)}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>
      <p className="sound-note">{SOUND_MODES.find(m => m.k === sound)!.note}</p>

      <div className="startbar">
        <button className="start" onClick={onStart}>
          Начать
        </button>
      </div>
    </section>
  )
}

/** Кнопка ± с автоповтором при удержании. */
function StepButton({ label, onStep, children }: { label: string; onStep: () => void; children: string }) {
  const timers = useRef<{ delay?: number; repeat?: number }>({})
  const step = useRef(onStep)
  useEffect(() => {
    step.current = onStep
  })

  const stop = () => {
    clearTimeout(timers.current.delay)
    clearInterval(timers.current.repeat)
  }
  useEffect(() => stop, [])

  return (
    <button
      className="step"
      aria-label={label}
      onPointerDown={e => {
        e.preventDefault()
        step.current()
        stop()
        timers.current.delay = window.setTimeout(() => {
          timers.current.repeat = window.setInterval(() => step.current(), 70)
        }, 420)
      }}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      // Клавиатура (Enter/Space) даёт click с detail === 0; указатель уже обработан выше.
      onClick={e => {
        if (e.detail === 0) step.current()
      }}
    >
      {children}
    </button>
  )
}
