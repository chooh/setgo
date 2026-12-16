import { useEffect, useRef, useState, type CSSProperties, type Dispatch, type SetStateAction } from 'react'
import { useT } from '../i18n'
import type { Dict } from '../strings'
import { InstallButton } from '../InstallButton'
import { LangPicker } from '../LangPicker'
import { hasAudioSession, type SoundKind, type SoundSession } from '../sound'
import {
  COLORS,
  FIELDS,
  PRESETS,
  OPEN_PREVIEW,
  build,
  clamp,
  entryWidth,
  fmt,
  fromDigits,
  isOpen,
  matchesPreset,
  showDigits,
  stepped,
  totalSeconds,
  type Block,
  type Field,
  type Settings,
} from '../workout'
import { parseWorkout } from '../workoutFormat'

type Props = {
  settings: Settings
  onChange: Dispatch<SetStateAction<Settings>>
  onStart: () => void
  sound: SoundKind
  onSound: (k: SoundKind) => void
  session: SoundSession
  onSession: (s: SoundSession) => void
  /** Есть скачанная новая версия — показать «Обновить». */
  onUpdate?: () => void
}

export function Setup({ settings, onChange, onStart, sound, onSound, session, onSession, onUpdate }: Props) {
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

      {/* В тренировке по тексту повторения и отдых «сколько нужно» — как полминуты, а не десять минут. */}
      <Preview blocks={blocks} open={settings.mode === 'workout' ? 30 : OPEN_PREVIEW} />

      {/* У «Свободного» настроек нет: всё, и подготовка тоже, — в тексте. */}
      {FIELDS[settings.mode].length > 0 && (
        <div className="fields">
          {FIELDS[settings.mode].map(f => (
            <FieldRow
              key={f.k}
              field={f}
              value={settings[f.k]}
              off={f.k === 'cycleRest' && settings.cycles < 2}
              onStep={dir => change(f, dir)}
              onSet={v => onChange(s => ({ ...s, [f.k]: v }))}
            />
          ))}
        </div>
      )}

      {settings.mode === 'workout' && (
        <WorkoutText value={settings.workout} onChange={workout => onChange(s => ({ ...s, workout }))} />
      )}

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
        <Seg options={KINDS} value={sound} label={k => t.soundKinds[k]} labelledBy="sound-label" onChange={onSound} />
        {/* Без аудиосессии (Android, десктоп) выбирать нечего: звук идёт через громкость медиа. */}
        {hasAudioSession() && sound !== 'off' && (
          <Seg
            options={SESSIONS}
            value={session}
            label={s => t.soundSessions[s].label}
            ariaLabel={t.soundSession}
            onChange={onSession}
          />
        )}
      </div>
      <p className="sound-note">{soundNote(t, sound, session)}</p>

      <div className="startbar">
        {/* Тренировку по тексту с ошибками не начать. */}
        <button className="start" disabled={!blocks.length} onClick={onStart}>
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
 * Секундомер без предела — шириной open.
 */
function Preview({ blocks, open }: { blocks: Block[]; open: number }) {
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
        <span key={i} style={{ '--g': i < blocks.length ? (isOpen(b) ? open : b.d) : 0, background: COLORS[b.t] } as CSSProperties} />
      ))}
    </div>
  )
}

/** Описание формата (workout-format.md в репозитории): по нему пишут тренировку и просят нейросеть. */
const FORMAT_GUIDE = 'https://github.com/chooh/setgo/blob/main/workout-format.md'

/**
 * Текст тренировки в формате SetGo (см. workoutFormat.ts) и ошибки разбора под ним,
 * над полем — ссылка на описание формата.
 * Пустое поле — без ошибок: там подсказка, а «Начать» и так недоступна. Подсказка —
 * словами, а не примером формата: серый пример принимали за настоящий текст.
 */
function WorkoutText({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const t = useT()
  const parsed = parseWorkout(value)
  const errors = parsed.ok || !value.trim() ? [] : parsed.errors
  return (
    <div className="wtext">
      <a className="wguide" href={FORMAT_GUIDE} target="_blank" rel="noopener noreferrer">
        {t.formatGuide} <span aria-hidden="true">↗</span>
      </a>
      <textarea
        aria-label={t.workoutText}
        aria-invalid={errors.length > 0}
        placeholder={t.workoutHint}
        value={value}
        rows={10}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        autoComplete="off"
        onChange={e => onChange(e.target.value)}
      />
      {errors.length > 0 && (
        <ul className="werrors" role="status">
          {errors.map((e, i) => (
            <li key={i}>{t.errorAt(e.line, t.parseErrors[e.code])}</li>
          ))}
        </ul>
      )}
    </div>
  )
}

/**
 * Строка настройки. При шаге строка вспыхивает своим цветом, значение прокатывается
 * вверх или вниз, а у предела строка «качает головой». Значение можно ввести
 * с клавиатуры: введённое за пределом встаёт на предел, и строка тоже «качает головой».
 */
function FieldRow({
  field: f,
  value,
  off,
  onStep,
  onSet,
}: {
  field: Field
  value: number
  off: boolean
  onStep: (dir: 1 | -1) => boolean
  onSet: (value: number) => void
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

  const enter = (v: number) => {
    const c = clamp(f, v)
    if (c !== value) {
      onSet(c)
      setHot(h => h + 1)
    }
    if (c !== v) setNope(true)
  }
  const text = f.zeroIsOpen && !value ? '∞' : f.type === 'time' ? fmt(value) : String(value)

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
      <span className="val">
        <Roll value={value} text={text} />
        <Entry field={f} text={text} label={t.fields[f.k]} onEnter={enter} onStep={step} />
      </span>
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

/**
 * Ввод с клавиатуры поверх значения: касание открывает цифровую клавиатуру.
 * Цифры вписываются справа, как в микроволновке: 1, 3, 0 — 01:30. Пока ничего
 * не введено, видно прежнее значение, первая цифра его заменяет; стёртые до конца
 * цифры возвращают его же. Enter или уход с поля — принять, Escape — отменить,
 * стрелки — как ±.
 */
function Entry({
  field: f,
  text,
  label,
  onEnter,
  onStep,
}: {
  field: Field
  text: string
  label: string
  onEnter: (value: number) => void
  onStep: (dir: 1 | -1) => boolean
}) {
  /** Введённые цифры; null — ничего не введено, видно прежнее значение. */
  const [draft, setDraft] = useState<string | null>(null)
  // Значение поменялось снаружи (± при открытой клавиатуре, пресет): черновик устарел,
  // иначе уход с поля записал бы его поверх.
  const [base, setBase] = useState(text)
  if (base !== text) {
    setBase(text)
    setDraft(null)
  }
  const cancel = useRef(false)
  const shown = draft === null ? text : showDigits(f, draft)

  return (
    <input
      className={draft === null ? 'fresh' : undefined}
      type="text"
      inputMode="numeric"
      enterKeyHint="done"
      autoComplete="off"
      aria-label={label}
      value={shown}
      onChange={e => {
        // Курсор всегда в конце: цифр стало больше — новые дописаны в конец, меньше — стёрта последняя.
        const typed = e.target.value.replace(/\D/g, '')
        const had = shown.replace(/\D/g, '')
        if (typed.length > had.length) {
          const next = ((draft ?? '') + typed.slice(had.length)).replace(/^0+(?=\d)/, '')
          setDraft(next.slice(-entryWidth(f)))
        } else setDraft(draft?.slice(0, -1) || null)
      }}
      // Цифры дописываются только в конец: курсор, поставленный в середину, возвращается туда.
      onSelect={e => {
        const el = e.currentTarget
        const n = el.value.length
        if (el.selectionStart !== n || el.selectionEnd !== n) el.setSelectionRange(n, n)
      }}
      onKeyDown={e => {
        if (e.key === 'Enter') e.currentTarget.blur()
        else if (e.key === 'Escape') {
          cancel.current = true
          e.currentTarget.blur()
        } else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
          e.preventDefault()
          setDraft(null)
          onStep(e.key === 'ArrowUp' ? 1 : -1)
        }
      }}
      onBlur={() => {
        if (draft !== null && !cancel.current) onEnter(fromDigits(f, draft))
        cancel.current = false
        setDraft(null)
      }}
    />
  )
}

const KINDS: SoundKind[] = ['off', 'beep', 'voice']
const SESSIONS: SoundSession[] = ['ambient', 'playback']

function soundNote(t: Dict, k: SoundKind, s: SoundSession) {
  if (k === 'off') return t.soundOffNote
  return hasAudioSession() ? t.soundSessions[s].note : t.soundMediaNote
}

/**
 * Выбор звука: сегменты с пилюлей, которая переезжает под выбранный.
 * Цвет пилюли — по значению: серая у «Без звука», голубая у «Фоном» (смешивается с музыкой), иначе зелёная.
 */
function Seg<T extends string>(props: {
  options: T[]
  value: T
  label: (v: T) => string
  labelledBy?: string
  ariaLabel?: string
  onChange: (v: T) => void
}) {
  const { options, value, label, onChange } = props
  return (
    <div
      className="seg"
      role="radiogroup"
      aria-labelledby={props.labelledBy}
      aria-label={props.ariaLabel}
      style={{ '--i': options.indexOf(value), '--n': options.length } as CSSProperties}
    >
      <span className="th" data-m={value} />
      {options.map(v => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)}>
          {label(v)}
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
