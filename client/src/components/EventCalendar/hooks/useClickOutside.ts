import { useEffect, useEffectEvent } from 'react'
import type { RefObject } from 'react'

/** Reports presses outside an element while active. */
export const useClickOutside = (
  isActive: boolean,
  ref: RefObject<HTMLElement | null>,
  onOutside: (target: EventTarget | null) => void,
  /** Another element whose presses do not count. */
  exceptRef?: RefObject<HTMLElement | null>,
): void => {
  const handlePress = useEffectEvent((event: PointerEvent) => {
    const path = event.composedPath()
    const isInside = [ref.current, exceptRef?.current].some((element) => element && path.includes(element))
    if (!isInside) onOutside(event.target)
  })

  useEffect(() => {
    if (!isActive) return
    const listener = (event: PointerEvent) => handlePress(event)
    // Capturing still sees the press when something on the page stops its propagation.
    document.addEventListener('pointerdown', listener, true)
    return () => document.removeEventListener('pointerdown', listener, true)
  }, [isActive])
}
