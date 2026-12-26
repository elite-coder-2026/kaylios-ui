import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { addDays, addMonths, endOfWeek, monthGrid, monthOf, parseInput, startOfWeek } from '../../../date-range-picker/calendarModel'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import { todayIn } from '../../../EventCalendar/core/zonedTime'
import { isRightToLeft } from '../../../EventCalendar/hooks/isRightToLeft'
import { useClickOutside } from '../../../EventCalendar/hooks/useClickOutside'
import { useFormats } from '../../state/ganttContext'
import * as S from './DatePicker.styles'
import type { DatePickerProps } from './DatePicker.types'

type CalendarDate = string

/** Text fields for a date and a time, with a button that opens a month to pick the date from. */
export const DatePicker = ({ label, value, onChange, problem, showErrors = false }: DatePickerProps) => {
  const { dates, time, timeZone } = useFormats()
  const { firstDay } = dates
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const rowRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  /** The date that arrow keys move, while the panel is open. */
  const [cursor, setCursor] = useState<CalendarDate | null>(null)
  const movesFocus = useRef(false)
  const isOpen = cursor !== null

  const [dateText, setDateText] = useState(() => dates.formatInput(value.date))
  const [timeText, setTimeText] = useState(() => time.format(Math.round(value.minutes)))
  const [hasLeft, setHasLeft] = useState(false)
  const parsedDate = parseInput(dateText, dates)
  const parsedTime = time.parse(timeText)
  const selected = parsedDate.ok ? parsedDate.date : null
  const showsErrors = hasLeft || showErrors
  const dateError = !showsErrors || parsedDate.ok ? null : parsedDate.message
  const timeError = !showsErrors || parsedTime.ok ? null : parsedTime.message
  const error = dateError ?? timeError ?? problem ?? null

  const change = (nextDate: string, nextTime: string) => {
    setDateText(nextDate)
    setTimeText(nextTime)
    setHasLeft(false)
    const date = parseInput(nextDate, dates)
    const minutes = time.parse(nextTime)
    onChange(date.ok && minutes.ok ? { date: date.date, minutes: minutes.value } : null)
  }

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
    closeAndReturn()
    change(dates.formatInput(date), timeText)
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
      Home: startOfWeek(cursor, firstDay),
      End: endOfWeek(cursor, firstDay),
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
      <S.Row ref={rowRef} role="group" aria-label={label}>
        <S.Fields $width="8.5rem">
          <S.Label htmlFor={`${id}-date`}>{label}</S.Label>
          <S.Input
            id={`${id}-date`}
            type="text"
            autoComplete="off"
            placeholder={dates.pattern}
            value={dateText}
            aria-invalid={dateError !== null || problem !== undefined}
            aria-describedby={error === null ? undefined : `${id}-error`}
            onChange={(event) => change(event.target.value, timeText)}
            onBlur={() => setHasLeft(true)}
          />
        </S.Fields>
        <S.Fields $width="6.5rem">
          <S.Label htmlFor={`${id}-time`}>Time</S.Label>
          <S.Input
            id={`${id}-time`}
            type="text"
            autoComplete="off"
            value={timeText}
            aria-invalid={timeError !== null || problem !== undefined}
            aria-describedby={error === null ? undefined : `${id}-error`}
            onChange={(event) => change(dateText, event.target.value)}
            onBlur={() => setHasLeft(true)}
          />
        </S.Fields>
        <S.IconButton
          ref={buttonRef}
          type="button"
          aria-label={`${label}: open calendar`}
          aria-haspopup="dialog"
          aria-expanded={isOpen}
          onClick={() => (isOpen ? close() : focusDate(selected ?? value.date))}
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
                {dates.weekdays.map(({ short, long }) => (
                  <S.Weekday key={long} scope="col" abbr={long}>
                    {short}
                  </S.Weekday>
                ))}
              </tr>
            </thead>
            <tbody>
              {monthGrid(monthOf(cursor), firstDay).map((week, index) => (
                <tr key={index}>
                  {week.map((date, column) => (
                    <S.Cell key={column} role="gridcell" aria-selected={date === null ? undefined : date === selected}>
                      {date !== null && (
                        <S.Day
                          type="button"
                          data-date={date}
                          tabIndex={date === cursor ? 0 : -1}
                          aria-label={dates.formatFull(date)}
                          aria-current={date === todayIn(timeZone) ? 'date' : undefined}
                          $isSelected={date === selected}
                          $isToday={date === todayIn(timeZone)}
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
