import type { KeyboardEvent, PointerEvent } from 'react'
import { isRightToLeft } from '../../../EventCalendar/hooks/isRightToLeft'
import * as S from './Splitter.styles'
import type { SplitterProps } from './Splitter.types'

const MIN = 15
const MAX = 85
const STEP = 5

/** Divides its parent element between the panes before and after it. */
export const Splitter = ({ value, onChange }: SplitterProps) => {
  const change = (next: number): void => onChange(Math.max(MIN, Math.min(MAX, next)))

  const handleKeyDown = (event: KeyboardEvent): void => {
    const forward = isRightToLeft(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight'
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') change(value + (event.key === forward ? STEP : -STEP))
    else if (event.key === 'Home') change(MIN)
    else if (event.key === 'End') change(MAX)
    else return
    event.preventDefault()
  }

  const handlePointerMove = (event: PointerEvent): void => {
    const parent = event.currentTarget.parentElement
    if (!event.currentTarget.hasPointerCapture(event.pointerId) || !parent) return
    const { left, right, width } = parent.getBoundingClientRect()
    if (width > 0) change(((isRightToLeft(parent) ? right - event.clientX : event.clientX - left) / width) * 100)
  }

  return (
    <S.Handle
      role="separator"
      aria-label="Width of the task list"
      aria-orientation="vertical"
      aria-valuemin={MIN}
      aria-valuemax={MAX}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onPointerDown={(event) => {
        if (event.button === 0) event.currentTarget.setPointerCapture(event.pointerId)
      }}
      onPointerMove={handlePointerMove}
      // Keeps the drag from selecting text.
      onMouseDown={(event) => event.preventDefault()}
    />
  )
}
