import { useEffect, useState } from 'react'
import { useT } from '../i18n'
import { CloseIcon } from '../icons'

/** Выход в два нажатия: первое взводит кнопку на 2,5 секунды. */
export function CloseButton({ onConfirm }: { onConfirm: () => void }) {
  const t = useT()
  const [armed, setArmed] = useState(false)
  useEffect(() => {
    if (!armed) return
    const t = setTimeout(() => setArmed(false), 2500)
    return () => clearTimeout(t)
  }, [armed])

  return (
    <button
      className={'lbtn' + (armed ? ' confirm' : '')}
      aria-label={t.exit}
      onClick={() => (armed ? onConfirm() : setArmed(true))}
    >
      {armed ? t.exitConfirm : <CloseIcon />}
    </button>
  )
}
