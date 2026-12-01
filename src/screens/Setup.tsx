import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import { useT } from '../i18n'
import type { Dict } from '../strings'
import { InstallButton } from '../InstallButton'
import { LangPicker } from '../LangPicker'
import { hasAudioSession, type SoundMode } from '../sound'
import {
  COLORS,
  FIELDS,
  PRESETS,
  OPEN_PREVIEW,
  build,
  fmt,
  isOpen,
  matchesPreset,
  stepped,
  totalSeconds,
  type Block,
  type Field,
  type Settings,
} from '../workout'

type Props = {
  settings: Settings
  onChange: Dispatch<SetStateAction<Settings>>
  onStart: () => void
  sound: SoundMode
  onSound: (m: SoundMode) => void
  /** Есть скачанная новая версия — показать «Обновить». */
  onUpdate?: () => void
}

export function Setup({ settings, onChange, onStart, sound, onSound, onUpdate }: Props) {
  const t = useT()
  const blocks = build(settings)
  // Выбранный пресет может оказаться за краем прокрутки (For Time в конце) — показываем его.
  const presets = useRef<HTMLDivElement>(null)
  useEffect(() => {
    presets.current?.querySelector('.on')?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [])
  /** Шаг поля; false — упёрлись в предел, значение не изменилось. */
  const change = (f: Field, dir: 1 | -1) => {
    if (stepped(f, settings[f.k], dir) === settings[f.k]) return false
    onChange(s => ({ ...s, [f.k]: stepped(f, s[f.k], dir) }))
    return true
  }

  return (
    <section className="screen" id="setup" aria-label={t.setup}>
      {onUpdate && (
        <div className="banner" role="status">
          <span>{t.updateAvailable}</span>
          <button className="chip on" onClick={onUpdate}>
            {t.update}
          </button>
        </div>
      )}
      <InstallButton />
      <div className="top">
        <div className="logo">
          Set<b>Go</b>
          <i className="tri" aria-hidden="true" />
        </div>
        <LangPicker />
      </div>
      <p className="tagline">Ready. SetGo.</p>

      <div className="presets" ref={presets}>
        {PRESETS.map(p => (
          <button
            key={p.id}
            className={'chip' + (matchesPreset(settings, p.v) ? ' on' : '')}
            onClick={() => onChange(s => ({ ...s, ...p.v }))}
          >
            {t.presets[p.id]}
          </button>
        ))}
      </div>

      <Preview blocks={blocks} />

      <div className="fields">
        {FIELDS[settings.mode].map(f => (
          <FieldRow
            key={f.k}
            field={f}
            value={settings[f.k]}
            off={f.k === 'cycleRest' && settings.cycles < 2}
            onStep={dir => change(f, dir)}
          />
        ))}
      </div>

      {settings.mode === 'intervals' && (
        <div className="summary">
          <span>{t.blocksTotal(blocks.length)}</span>
          <strong>{fmt(totalSeconds(blocks))}</strong>
        </div>
      )}
      <div className="sound">
        <span className="flabel" id="sound-label">
          {t.sound}
        </span>
        <SoundModes value={sound} onChange={onSound} />
      </div>
      <p className="sound-note">{soundLabel(t, sound).note}</p>

      <div className="startbar">
        <button className="start" onClick={onStart}>
          {t.start}
        </button>
      </div>
    </section>
  )
}

/**
 * Полоса блоков тренировки. Блоки плавно растут и сжимаются при изменении настроек:
 * новые вырастают из нуля (@starting-style в styles.css), лишние сначала сжимаются,
 * а потом удаляются. Когда блоков много (dense), без анимации.
 * Секундомер без предела — шириной OPEN_PREVIEW.
 */
function Preview({ blocks }: { blocks: Block[] }) {
  const [shown, setShown] = useState(blocks)
  const [prev, setPrev] = useState(blocks)
  if (prev !== blocks) {
    setPrev(blocks)
    setShown(blocks.length >= shown.length ? blocks : [...blocks, ...shown.slice(blocks.length)])
  }
  // Сотни полосок тоньше пикселя: анимация не видна, а пересчёт раскладки у каждой
  // в каждом кадре на телефоне дёргает интерфейс.
  const dense = blocks.length > 90
  useEffect(() => {
    if (shown.length <= blocks.length) return
    const t = setTimeout(() => setShown(blocks), 450)
    return () => clearTimeout(t)
  }, [shown, blocks])

  return (
    <div
      className={'preview' + (dense ? ' dense' : '')}
      aria-hidden="true"
      style={{ gap: dense ? 0 : blocks.length > 40 ? 1 : 2 }}
    >
      {shown.map((b, i) => (
        <span key={i} style={{ '--g': i < blocks.length ? (isOpen(b) ? OPEN_PREVIEW : b.d) : 0, background: COLORS[b.t] } as CSSProperties} />
      ))}
    </div>
  )
}

/**
 * Строка настройки. При шаге строка вспыхивает своим цветом, значение прокатывается
 * вверх или вниз, а у предела строка «качает головой».
 */
function FieldRow({
  field: f,
  value,
  off,
  onStep,
}: {
  field: Field
  value: number
  off: boolean
  onStep: (dir: 1 | -1) => boolean
}) {
  const t = useT()
  const [hot, setHot] = useState(0)
  const [nope, setNope] = useState(false)
  useEffect(() => {
    if (!hot) return
    const id = setTimeout(() => setHot(0), 200)
    return () => clearTimeout(id)
  }, [hot])

  const step = (dir: 1 | -1) => {
    const ok = onStep(dir)
    if (ok) setHot(h => h + 1)
    else setNope(true)
    return ok
  }

  return (
    <div
      className={'field' + (off ? ' off' : '') + (hot ? ' hot' : '') + (nope ? ' nope' : '')}
      style={{ '--c': f.color ?? 'var(--text)' } as CSSProperties}
      onAnimationEnd={e => e.animationName === 'nope' && setNope(false)}
    >
      <span className={'dot' + (f.type === 'count' ? ' count' : '')} />
      <span className="flabel">{t.fields[f.k]}</span>
      <StepButton label={t.less(t.fields[f.k])} onStep={() => step(-1)}>
        −
      </StepButton>
      <Roll value={value} text={f.zeroIsOpen && !value ? '∞' : f.type === 'time' ? fmt(value) : String(value)} />
      <StepButton label={t.more(t.fields[f.k])} onStep={() => step(1)}>
        +
      </StepButton>
    </div>
  )
}

/** Значение, которое при изменении прокатывается: больше — снизу вверх, меньше — сверху вниз. */
function Roll({ value, text }: { value: number; text: string }) {
  const [roll, setRoll] = useState({ value, dir: 0, n: 0 })
  if (roll.value !== value) setRoll({ value, dir: value > roll.value ? 1 : -1, n: roll.n + 1 })
  return (
    <output aria-live="polite">
      <span key={roll.n} className={roll.dir > 0 ? 'up' : roll.dir < 0 ? 'dn' : undefined}>
        {text}
      </span>
    </output>
  )
}

/** Без аудиосессии остаются «Без звука» и «Со звуком»; сохранённый playback показываем как «Со звуком». */
function soundModes(): SoundMode[] {
  return hasAudioSession() ? ['off', 'ambient', 'playback'] : ['off', 'ambient']
}

function shownMode(m: SoundMode): SoundMode {
  return m === 'playback' && !hasAudioSession() ? 'ambient' : m
}

function soundLabel(t: Dict, m: SoundMode) {
  return hasAudioSession() || m === 'off' ? t.soundModes[m] : t.soundMedia
}

/** Выбор звука: сегменты с пилюлей, которая переезжает под выбранный. */
function SoundModes({ value, onChange }: { value: SoundMode; onChange: (m: SoundMode) => void }) {
  const t = useT()
  const modes = soundModes()
  const shown = shownMode(value)
  return (
    <div
      className="seg"
      role="radiogroup"
      aria-labelledby="sound-label"
      style={{ '--i': modes.indexOf(shown), '--n': modes.length } as CSSProperties}
    >
      {/* Без аудиосессии «Со звуком» — зелёный, как «Всегда»: голубой у «Фоновых» про смешивание с музыкой. */}
      <span className="th" data-m={hasAudioSession() || shown === 'off' ? shown : 'playback'} />
      {modes.map(m => (
        <button key={m} role="radio" aria-checked={shown === m} onClick={() => onChange(m)}>
          {soundLabel(t, m).label}
        </button>
      ))}
    </div>
  )
}

/**
 * Кнопка ± с автоповтором при удержании: через 420 мс — каждые 90 мс,
 * после 1,8 с удержания — вдвое чаще. onStep возвращает false у предела — повтор стоп.
 */
function StepButton({ label, onStep, children }: { label: string; onStep: () => boolean; children: string }) {
  const timer = useRef<number | undefined>(undefined)
  const step = useRef(onStep)
  useEffect(() => {
    step.current = onStep
  })

  const stop = () => clearTimeout(timer.current)
  useEffect(() => stop, [])

  return (
    <button
      className="step"
      aria-label={label}
      onPointerDown={e => {
        e.preventDefault()
        stop()
        if (!step.current()) return
        const t0 = performance.now()
        const repeat = () => {
          if (!step.current()) return
          timer.current = window.setTimeout(repeat, performance.now() - t0 > 1800 ? 45 : 90)
        }
        timer.current = window.setTimeout(repeat, 420)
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
