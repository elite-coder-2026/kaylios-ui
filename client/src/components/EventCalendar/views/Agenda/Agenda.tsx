import { useId, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, SyntheticEvent } from 'react'
import { useVirtualizer } from '../../../virtual-list/useVirtualizer'
import { createAgendaRows } from '../../core/agendaRows'
import type { AgendaRow } from '../../core/agendaRows'
import { stepDate } from '../../core/navigation'
import { isRightToLeft } from '../../hooks/isRightToLeft'
import * as S from './Agenda.styles'
import type { AgendaProps } from './Agenda.types'
import { AgendaItem } from './AgendaItem'

const OVERSCAN = 5
const rowKey = ({ id }: AgendaRow): string => id
const estimateHeight = ({ type }: AgendaRow): number => (type === 'day' ? 48 : 36)
const rowOf = (target: EventTarget): string | undefined =>
  target instanceof Element ? target.closest<HTMLElement>('[data-row]')?.dataset.row : undefined

/** The events of a month, grouped by day. Only the rows near the screen are rendered. */
export const Agenda = <TMeta,>({
  view,
  date,
  title,
  entries,
  range,
  openKey,
  onDateChange,
  renderEvent,
}: AgendaProps<TMeta>) => {
  const id = useId()
  const viewportRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const rows = useMemo(() => createAgendaRows(entries, range), [entries, range])
  const {
    layout,
    range: rendered,
    observeRow,
    handleScroll,
    cancelScroll,
    scrollToIndex,
  } = useVirtualizer({
    items: rows,
    getKey: rowKey,
    estimateHeight,
    height: S.VIEWPORT_PX,
    overscan: OVERSCAN,
    stickToBottom: false,
    footerState: '',
    viewportRef,
    footerRef,
  })

  /** The row that was last used. Until then, the first event from the calendar's date on is active. */
  const [usedRow, setUsedRow] = useState<string | null>(null)
  const [followedDate, setFollowedDate] = useState(date)
  if (date !== followedDate) {
    setFollowedDate(date)
    setUsedRow(null)
  }
  const isOpen = (row: AgendaRow<TMeta> | undefined): boolean =>
    openKey !== null && row?.type === 'event' && row.entry.occurrence.key === openKey
  const usedIndex = usedRow === null ? -1 : (layout.indexById.get(usedRow) ?? -1)
  const nextIndex = rows.findIndex((row) => row.type === 'event' && row.date >= date)
  const restingIndex = [usedIndex, nextIndex, rows.length - 1].find((index) => index !== -1) ?? -1
  const openIndex = isOpen(rows[restingIndex]) ? restingIndex : rows.findIndex(isOpen)
  const activeIndex = openIndex === -1 ? restingIndex : openIndex

  const hasRows = rows.length > 0
  const scrollToDate = useRef(() => {})
  useLayoutEffect(() => {
    scrollToDate.current = () => scrollToIndex(rows.findIndex((row) => row.date >= date), 'start')
  })
  useLayoutEffect(() => {
    if (hasRows) scrollToDate.current()
  }, [date, hasRows])
  useLayoutEffect(() => {
    if (openIndex !== -1) scrollToIndex(openIndex, 'auto')
  }, [openIndex, scrollToIndex])

  /** Set when the keyboard moves on, until the row it leads to is rendered. */
  const wantsFocus = useRef(false)
  useLayoutEffect(() => {
    if (!wantsFocus.current) return
    wantsFocus.current = false
    const card = viewportRef.current?.querySelector<HTMLElement>('[data-row] [tabindex="0"]')
    // A month without events has nothing to focus, but the keys must keep working there.
    ;(card ?? viewportRef.current)?.focus({ preventScroll: true })
  })

  const focusRow = (index: number, direction: 1 | -1) => {
    const row = rows[index]
    if (!row) return
    wantsFocus.current = true
    setUsedRow(row.id)
    // Going up, the heading of a day comes into view with its first event.
    const isFirstOfDay = rows[index - 1]?.type === 'day'
    scrollToIndex(direction === -1 && isFirstOfDay ? index - 1 : index, 'auto')
  }
  const findEvent = (from: number, direction: 1 | -1): number => {
    for (let index = from; index >= 0 && index < rows.length; index += direction) {
      if (rows[index]?.type === 'event') return index
    }
    return -1
  }
  const focusDay = (direction: 1 | -1) => {
    const current = rows[activeIndex]?.date
    const days = rows.flatMap((row, index) => (row.type === 'day' ? [{ date: row.date, index }] : []))
    const target = days[days.findIndex((day) => day.date === current) + direction]
    if (target) focusRow(target.index + 1, direction)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
    const forward = isRightToLeft(event.currentTarget) ? -1 : 1
    const changeMonth = (direction: 1 | -1) => {
      wantsFocus.current = true
      onDateChange(stepDate(view, date, direction))
    }
    const actions: Partial<Record<string, () => void>> = {
      ArrowDown: () => focusRow(findEvent(activeIndex + 1, 1), 1),
      ArrowUp: () => focusRow(findEvent(activeIndex - 1, -1), -1),
      ArrowRight: () => focusDay(forward),
      ArrowLeft: () => focusDay(forward === 1 ? -1 : 1),
      Home: () => focusRow(findEvent(0, 1), -1),
      End: () => focusRow(findEvent(rows.length - 1, -1), 1),
      PageDown: () => changeMonth(1),
      PageUp: () => changeMonth(-1),
    }
    const action = actions[event.key]
    if (!action) return
    event.preventDefault()
    action()
  }
  const handleUse = (event: SyntheticEvent) => {
    const row = rowOf(event.target)
    if (row !== undefined) setUsedRow(row)
  }

  const indexes = rendered
    ? Array.from({ length: rendered.end - rendered.start + 1 }, (_, offset) => rendered.start + offset)
    : []
  // The active event stays rendered, because removing it would drop focus and its popover.
  if (activeIndex !== -1 && !indexes.includes(activeIndex)) {
    if (rendered && activeIndex < rendered.start) indexes.unshift(activeIndex)
    else indexes.push(activeIndex)
  }

  return (
    <S.Root>
      <S.Hint id={`${id}-hint`}>
        Use up and down to move between events, left and right to move between days, and Page Up and Page Down to change
        the month. Press Enter for the details of an event.
      </S.Hint>
      <S.Viewport
        ref={viewportRef}
        role="group"
        aria-label={title}
        aria-describedby={`${id}-hint`}
        tabIndex={hasRows ? -1 : 0}
        onScroll={handleScroll}
        onWheel={cancelScroll}
        onTouchStart={cancelScroll}
        onPointerDown={cancelScroll}
        onKeyDown={handleKeyDown}
      >
        <S.List role="list" $height={layout.tree.total} onFocus={handleUse} onClickCapture={handleUse}>
          {indexes.map((index) => {
            const row = rows[index]
            return (
              row && (
                <AgendaItem
                  key={row.id}
                  row={row}
                  index={index}
                  setSize={rows.length}
                  top={layout.tree.offsetOf(index)}
                  isActive={index === activeIndex}
                  observe={observeRow}
                  renderEvent={renderEvent}
                />
              )
            )
          })}
        </S.List>
        <div ref={footerRef} />
      </S.Viewport>
    </S.Root>
  )
}
