const stroke = { fill: 'none', stroke: 'currentColor', strokeLinecap: 'round', strokeLinejoin: 'round' } as const

export const CloseIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2.6}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
)

export const SoundIcon = ({ on }: { on: boolean }) => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2.2}>
    <path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor" />
    <path d={on ? 'M16.5 8.5a5 5 0 010 7M19 6a8.5 8.5 0 010 12' : 'M17 9l5 6M22 9l-5 6'} />
  </svg>
)

export const PrevIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2.6}>
    <path d="M12 6l-6 6 6 6M19 6l-6 6 6 6" />
  </svg>
)

export const NextIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2.6}>
    <path d="M5 6l6 6-6 6M12 6l6 6-6 6" />
  </svg>
)

export const StopIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <rect x="5.5" y="5.5" width="13" height="13" rx="2" />
  </svg>
)

export const PlayIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <path d="M7 4.5v15l13-7.5z" />
  </svg>
)

export const PauseIcon = () => (
  <svg viewBox="0 0 24 24" fill="currentColor">
    <rect x="5.5" y="4" width="4.5" height="16" rx="1" />
    <rect x="14" y="4" width="4.5" height="16" rx="1" />
  </svg>
)

export const DownloadIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2.4} aria-hidden="true">
    <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
  </svg>
)

/** Значок «Поделиться» из Safari. */
export const ShareIcon = ({ label }: { label: string }) => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2} aria-label={label} role="img">
    <path d="M12 3v12M8 7l4-4 4 4M7 11H5v10h14V11h-2" />
  </svg>
)

export const GlobeIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="M3 12h18M12 3c2.5 2.6 3.8 5.6 3.8 9s-1.3 6.4-3.8 9c-2.5-2.6-3.8-5.6-3.8-9S9.5 5.6 12 3z" />
  </svg>
)

export const ChevronIcon = () => (
  <svg viewBox="0 0 24 24" {...stroke} strokeWidth={2.6} aria-hidden="true">
    <path d="M6 9l6 6 6-6" />
  </svg>
)
