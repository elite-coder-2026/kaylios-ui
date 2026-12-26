import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { addDays, addMonths, endOfWeek, monthGrid, monthOf, parseInput, startOfWeek } from '../../../date-range-picker/calendarModel'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import type { CalendarDate } from '../../EventCalendar.types'
import { isRightToLeft } from '../../hooks/isRightToLeft'
import { useClickOutside } from '../../hooks/useClickOutside'
import { useDraftText } from '../../hooks/useDraftText'
import { selectWeekdayNames } from '../../state/selectors'
import { useSettings } from '../../state/settings'
import * as S from './DatePicker.styles'
import type { DatePickerProps } from './DatePicker.types'

/** A text field for typing a date, with a button that opens a month to pick from. */
export const DatePicker = ({ label, value, onChange, problem }: DatePickerProps) => {
  const { dates, weekStartsOn, today } = useSettings()
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  /** The date that arrow keys move, while the panel is open. */
  const [cursor, setCursor] = useState<CalendarDate | null>(null)
  const movesFocus = useRef(false)
  const isOpen = cursor !== null

  const draft = useDraftText({
    value,
    onChange,
    format: dates.formatInput,
    parse: (text) => {
      const parsed = parseInput(text, dates)
      return parsed.ok ? { ok: true, value: parsed.date } : parsed
    },
  })
  const error = draft.error ?? problem ?? null

  const close = () => setCursor(null)
  useClickOutside(isOpen, rootRef, close)
  useAnchoredPosition({ open: isOpen, anchorRef: rowRef, floatingRef: panelRef })
  useLayoutEffect(() => {
    if (cursor === null || !movesFocus.current) return
    movesFocus.current = false
    panelRef.current?.querySelector<HTMLElement>(`[data-date="${cursor}"]`)?.focus()
  }, [cursor])

  const focusDate = (date: CalendarDate) => {
    movesFocus.current = true
    setCursor(date)
  }

  const closeAndReturn = () => {
    close()
    buttonRef.current?.focus()
  }

  const pick = (date: CalendarDate) => {
    draft.reset()
    closeAndReturn()
    if (date !== value) onChange(date)
  }

  const handleGridKeyDown = (event: KeyboardEvent) => {
    if (cursor === null || event.altKey || event.ctrlKey || event.metaKey) return
    const forward = isRightToLeft(event.currentTarget) ? -1 : 1
    const months = event.shiftKey ? 12 : 1
    const targets: Record<string, CalendarDate | undefined> = {
      ArrowRight: addDays(cursor, forward),
      ArrowLeft: addDays(cursor, -forward),
      ArrowDown: addDays(cursor, 7),
      ArrowUp: addDays(cursor, -7),
      Home: startOfWeek(cursor, weekStartsOn),
      End: endOfWeek(cursor, weekStartsOn),
      PageDown: addMonths(cursor, months),
      PageUp: addMonths(cursor, -months),
    }
    const target = targets[event.key]
    if (target === undefined) return
    event.preventDefault()
    focusDate(target)
  }

  return (
    <S.Root
      ref={rootRef}
      onBlur={(event) => {
        // Focus leaves for good only when it lands on something outside.
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close()
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !isOpen) return
        event.preventDefault()
        event.stopPropagation()
        closeAndReturn()
      }}
    >
      <S.Label htmlFor={`${id}-input`}>{label}</S.Label>
      <S.Row ref={rowRef}>
        <S.Input
          id={`${id}-input`}
          type="text"
          autoComplete="off"
          placeholder={dates.pattern}
          value={draft.text}
          aria-invalid={error !== null}
          aria-describedby={error === null ? undefined : `${id}-error`}
          onChange={(event) => draft.type(event.target.value)}
          onBlur={draft.commit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') draft.commit()
          }}
        />
        <S.IconButton
          ref={buttonRef}
          type="button"
          aria-label={`${label}: open calendar`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => (isOpen ? close() : focusDate(value))}
        >
          <span aria-hidden="true">▦</span>
        </S.IconButton>
      </S.Row>
      {error !== null && <S.Error id={`${id}-error`}>{error}</S.Error>}
      {cursor !== null && (
        <S.Panel ref={panelRef} role="dialog" aria-label={label}>
          <S.Header>
            <S.IconButton type="button" aria-label="Previous month" onClick={() => setCursor(addMonths(cursor, -1))}>
              <span aria-hidden="true">‹</span>
            </S.IconButton>
            <S.Month id={`${id}-month`}>{dates.formatMonth(cursor)}</S.Month>
            <S.IconButton type="button" aria-label="Next month" onClick={() => setCursor(addMonths(cursor, 1))}>
              <span aria-hidden="true">›</span>
            </S.IconButton>
          </S.Header>
          <S.Grid role="grid" aria-labelledby={`${id}-month`} onKeyDown={handleGridKeyDown}>
            <thead>
              <tr>
                {selectWeekdayNames(dates, weekStartsOn).map(({ short, long }) => (
                  <S.Weekday key={long} scope="col" abbr={long}>
                    {short}
                  </S.Weekday>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(monthOf(cursor), weekStartsOn).map((week, index) => (
                <tr key={index}>
                  {week.map((date, column) => (
                    <S.Cell key={column} role="gridcell" aria-selected={date === null ? undefined : date === value}>
                      {date !== null && (
                        <S.Day
                          type="button"
                          data-date={date}
                          tabIndex={date === cursor ? 0 : -1}
                          aria-label={dates.formatFull(date)}
                          aria-current={date === today ? 'date' : undefined}
                          $isSelected={date === value}
                          $isToday={date === today}
                          onClick={() => pick(date)}
                        >
                          {Number(date.slice(8))}
                        </S.Day>
                      )}
                    </S.Cell>
                  ))}
                </tr>
              ))}
            </tbody>
          </S.Grid>
        </S.Panel>
      )}
    </S.Root>
  )
}
