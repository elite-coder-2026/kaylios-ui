import { useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import type { CalendarDate } from '../EventCalendar.types'

/** One cell of a view. Views with several rows per day tell them apart by area. */
export interface CellPosition {
  area: string
  date: CalendarDate
}

/** Goes in `data-cell` on a cell, and in `data-cells` on each item that the cell holds. */
export const cellKey = ({ area, date }: CellPosition): string => `${area}:${date}`

interface Options {
  gridRef: RefObject<HTMLElement | null>
  /** The calendar's date, which the cursor follows whenever it changes. */
  date: CalendarDate
  /** Every area there is. The cursor starts in the first. */
  areas: readonly string[]
  visibleDates: readonly CalendarDate[]
  /** Whether moving to a date keeps the view where it is. */
  staysOn: (date: CalendarDate) => boolean
  /** The cell a key leads to, or null when the key means nothing. */
  getTarget: (event: KeyboardEvent, from: CellPosition) => CellPosition | null
  onDateChange: (date: CalendarDate) => void
}

interface GridCursor {
  /** The only cell in the tab order. */
  cursor: CellPosition
  handleKeyDown: (event: KeyboardEvent) => void
  handlePointerDown: (event: PointerEvent) => void
}

/**
 * Keyboard movement for a grid of days. Arrows move between cells, Enter goes into a cell's events,
 * where up and down move between them, and Escape returns to the cell.
 */
export const useGridCursor = ({
  gridRef,
  date,
  areas,
  visibleDates,
  staysOn,
  getTarget,
  onDateChange,
}: Options): GridCursor => {
  const [stored, setStored] = useState<CellPosition>({ area: areas[0] ?? '', date })
  const [followedDate, setFollowedDate] = useState(date)
  if (date !== followedDate) {
    setFollowedDate(date)
    setStored({ ...stored, date })
  }
  // The date may fall on a hidden weekday, but there must always be one tab stop.
  const cursorDate = visibleDates.includes(stored.date)
    ? stored.date
    : (visibleDates.find((visible) => visible >= stored.date) ?? visibleDates.at(-1) ?? stored.date)
  // Its column may be gone, when columns are resources.
  const area = areas.includes(stored.area) ? stored.area : (areas[0] ?? stored.area)
  const cursor = { area, date: cursorDate }
  const key = cellKey(cursor)

  /** The cell that takes focus once it is rendered. */
  const wanted = useRef<string | null>(null)
  const focusCell = (target: string) =>
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${target}"]`)?.focus()
  useLayoutEffect(() => {
    if (wanted.current !== key) return
    wanted.current = null
    gridRef.current?.querySelector<HTMLElement>(`[data-cell="${key}"]`)?.focus()
  }, [gridRef, key])

  const moveTo = (target: CellPosition) => {
    const next = cellKey(target)
    if (next === key) {
      focusCell(next)
      return
    }
    wanted.current = next
    if (staysOn(target.date)) {
      setStored(target)
    } else {
      setStored({ ...stored, area: target.area })
      onDateChange(target.date)
    }
  }

  const itemsOfCell = (): HTMLElement[] => [
    ...(gridRef.current?.querySelectorAll<HTMLElement>(`[data-cells~="${key}"]`) ?? []),
  ]

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof Element)) return
    const item = event.target.closest<HTMLElement>('[data-cells]')
    const items = itemsOfCell()
    const focusItem = (index: number) => {
      event.preventDefault()
      items[Math.max(0, Math.min(index, items.length - 1))]?.focus()
    }
    if (item) {
      const index = items.indexOf(item)
      if (event.key === 'ArrowDown') return focusItem(index + 1)
      if (event.key === 'ArrowUp') return focusItem(index - 1)
      if (event.key === 'Home') return focusItem(0)
      if (event.key === 'End') return focusItem(items.length - 1)
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        return focusCell(key)
      }
      if (event.key === 'Enter' || event.key === ' ') return
    } else if (event.key === 'Enter') {
      return focusItem(0)
    }
    const target = getTarget(event, cursor)
    if (!target) return
    event.preventDefault()
    moveTo(target)
  }

  const handlePointerDown = (event: PointerEvent) => {
    if (!(event.target instanceof Element)) return
    const pressed = event.target.closest<HTMLElement>('[data-cell]')?.dataset.cell
    const [area, pressedDate] = pressed?.split(':') ?? []
    if (area !== undefined && pressedDate !== undefined) setStored({ area, date: pressedDate })
  }

  return { cursor, handleKeyDown, handlePointerDown }
}
