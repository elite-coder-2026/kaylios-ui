import { useEffect, useEffectEvent } from 'react'

interface Options {
  isActive: boolean
  /** Returns whether the key meant anything. */
  onKey: (event: KeyboardEvent) => boolean
  onSave: () => void
  onCancel: () => void
}

/**
 * Move mode. It listens on the window, because the event being moved can leave the screen, and focus
 * with it.
 */
export const useKeyboardSession = ({ isActive, onKey, onSave, onCancel }: Options): void => {
  const press = useEffectEvent(onKey)
  const save = useEffectEvent(onSave)
  const cancel = useEffectEvent(onCancel)
  useEffect(() => {
    if (!isActive) return
    const handleKey = (event: KeyboardEvent) => {
      if (event.altKey || event.ctrlKey || event.metaKey) return
      if (event.key === 'Tab') {
        cancel()
        return
      }
      const isSave = event.key === 'Enter' || event.key === ' '
      const isKnown = isSave || event.key === 'Escape' || press(event)
      // Other keys do nothing here, but must not reach the grid either.
      event.stopPropagation()
      if (!isKnown) return
      event.preventDefault()
      if (isSave) save()
      if (event.key === 'Escape') cancel()
    }
    const handleCancel = () => cancel()
    window.addEventListener('keydown', handleKey, { capture: true })
    window.addEventListener('pointerdown', handleCancel, { capture: true })
    window.addEventListener('blur', handleCancel)
    return () => {
      window.removeEventListener('keydown', handleKey, { capture: true })
      window.removeEventListener('pointerdown', handleCancel, { capture: true })
      window.removeEventListener('blur', handleCancel)
    }
  }, [isActive])
}
