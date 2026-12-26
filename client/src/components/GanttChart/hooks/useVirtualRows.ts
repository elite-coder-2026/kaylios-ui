import { useLayoutEffect, useState } from 'react'
import { HEADER_HEIGHT, ROW_HEIGHT, SCROLLBAR_HEIGHT } from '../timeline/metrics'

const OVERSCAN = 8
/** Used until the element has been measured. */
const FIRST_HEIGHT = 600

export interface RowRange {
  first: number
  /** Exclusive. */
  end: number
}

export const rowsInView = (scrollTop: number, height: number, count: number): RowRange => {
  const first = Math.min(Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN), count)
  return { first, end: Math.min(count, Math.ceil((scrollTop + height) / ROW_HEIGHT) + OVERSCAN) }
}

/** The rows to render. Changes only when other rows come into view, and not on every scroll event. */
export const useVirtualRows = (scroller: HTMLElement | null, count: number): RowRange => {
  const [range, setRange] = useState(() => rowsInView(0, FIRST_HEIGHT, count))

  useLayoutEffect(() => {
    if (!scroller) return
    const update = (): void => {
      const next = rowsInView(scroller.scrollTop, scroller.clientHeight, count)
      setRange((old) => (old.first === next.first && old.end === next.end ? old : next))
    }
    update()
    scroller.addEventListener('scroll', update, { passive: true })
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    observer?.observe(scroller)
    return () => {
      scroller.removeEventListener('scroll', update)
      observer?.disconnect()
    }
  }, [scroller, count])

  // Rows may have gone since the last measurement.
  return { first: Math.min(range.first, count), end: Math.min(range.end, count) }
}

/** Scrolls just far enough to show a row between the sticky header and the scrollbar. */
export const scrollToRow = (scroller: HTMLElement, index: number): void => {
  const top = index * ROW_HEIGHT
  const height = scroller.clientHeight - HEADER_HEIGHT - SCROLLBAR_HEIGHT
  if (top < scroller.scrollTop) scroller.scrollTop = top
  else if (top + ROW_HEIGHT > scroller.scrollTop + height) scroller.scrollTop = top + ROW_HEIGHT - height
}
