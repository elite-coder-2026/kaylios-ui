import { useEffect, useEffectEvent, useRef } from 'react'
import type { RefObject } from 'react'
import { autoScroll } from './autoScroll'
import type { ScreenPoint, ScrollArea } from './autoScroll'

const MOUSE_DISTANCE_PX = 5
const TOUCH_HOLD_MS = 200
/** Moving further than this before the hold is over means scrolling. */
const TOUCH_SLOP_PX = 8

export interface PointerPress {
  pointerId: number
  pointerType: string
  origin: ScreenPoint
}

interface Options {
  /** The press being followed, or null when there is none. */
  press: PointerPress | null
  gridRef: RefObject<HTMLElement | null>
  getScrollArea: () => ScrollArea | null
  /** Called when the drag starts, and whenever the point under the pointer may have changed. */
  onMove: (at: ScreenPoint) => void
  onDrop: () => void
  onCancel: () => void
  /** The press ended before it became a drag. */
  onRelease: () => void
}

/** Follows one press from pointer down to its end. All listeners go away when the press does. */
export const usePointerSession = ({ press, gridRef, getScrollArea, onMove, onDrop, onCancel, onRelease }: Options): void => {
  const isDragging = useRef(false)
  const move = useEffectEvent(onMove)
  const drop = useEffectEvent(onDrop)
  const cancel = useEffectEvent(onCancel)
  const release = useEffectEvent(onRelease)
  const scroll = useEffectEvent((at: ScreenPoint, origin: ScreenPoint) => {
    const area = getScrollArea()
    return area !== null && autoScroll(area, at, origin)
  })

  // Safari only lets a touch be kept from scrolling by a listener that was there before it began.
  useEffect(() => {
    const grid = gridRef.current
    const keepFromScrolling = (event: TouchEvent) => {
      if (isDragging.current && event.cancelable) event.preventDefault()
    }
    grid?.addEventListener('touchmove', keepFromScrolling, { passive: false })
    return () => grid?.removeEventListener('touchmove', keepFromScrolling)
  }, [gridRef])

  useEffect(() => {
    if (!press) return
    const { pointerId, origin } = press
    const isMouse = press.pointerType === 'mouse'
    let last = origin
    let frame = 0
    const followScroll = () => {
      if (scroll(last, origin)) move(last)
      frame = requestAnimationFrame(followScroll)
    }
    const start = () => {
      isDragging.current = true
      move(last)
      frame = requestAnimationFrame(followScroll)
    }
    const hold = isMouse ? undefined : setTimeout(start, TOUCH_HOLD_MS)

    const handleMove = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return
      last = { x: event.clientX, y: event.clientY }
      if (isDragging.current) {
        move(last)
        return
      }
      const distance = Math.hypot(last.x - origin.x, last.y - origin.y)
      if (isMouse && distance >= MOUSE_DISTANCE_PX) start()
      if (!isMouse && distance > TOUCH_SLOP_PX) release()
    }
    const handleUp = (event: PointerEvent) => {
      if (event.pointerId !== pointerId) return
      if (!isDragging.current) {
        release()
        return
      }
      // The browser still sends a click after a drag that ends where it began.
      const swallow = (click: MouseEvent) => click.stopPropagation()
      window.addEventListener('click', swallow, { capture: true })
      setTimeout(() => window.removeEventListener('click', swallow, { capture: true }))
      drop()
    }
    const handleCancel = (event: PointerEvent) => {
      if (event.pointerId === pointerId) handleBlur()
    }
    const handleBlur = () => (isDragging.current ? cancel() : release())
    const handleKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || !isDragging.current) return
      event.preventDefault()
      event.stopPropagation()
      cancel()
    }
    // A long touch would open the browser's own menu.
    const handleMenu = (event: MouseEvent) => {
      if (!isMouse) event.preventDefault()
    }
    window.addEventListener('pointermove', handleMove)
    window.addEventListener('pointerup', handleUp)
    window.addEventListener('pointercancel', handleCancel)
    window.addEventListener('blur', handleBlur)
    window.addEventListener('keydown', handleKey, { capture: true })
    window.addEventListener('contextmenu', handleMenu)
    return () => {
      isDragging.current = false
      clearTimeout(hold)
      cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', handleMove)
      window.removeEventListener('pointerup', handleUp)
      window.removeEventListener('pointercancel', handleCancel)
      window.removeEventListener('blur', handleBlur)
      window.removeEventListener('keydown', handleKey, { capture: true })
      window.removeEventListener('contextmenu', handleMenu)
    }
  }, [press])
}
