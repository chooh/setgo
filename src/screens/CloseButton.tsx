import { useEffect, useState } from 'react'
import { CloseIcon } from '../icons'

/** Выход в два нажатия: первое взводит кнопку на 2,5 секунды. */
export function CloseButton({ onConfirm, className = 'iconbtn' }: { onConfirm: () => void; className?: string }) {
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 2500)
    return () => clearTimeout(t)
  }, [armed])

  return (
    <button
      className={className + (armed ? ' confirm' : '')}
      aria-label="Завершить тренировку"
      onClick={() => (armed ? onConfirm() : setArmed(true))}
    >
      {armed ? 'Завершить?' : <CloseIcon />}
    </button>
  )
}
