import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { FocusEvent, KeyboardEvent } from 'react'
import { VisuallyHidden } from '../shared/styles'
import { useAnchoredPosition } from '../shared/useAnchoredPosition'
import {
  addDays,
  addMonths,
  assertIso,
  checkRange,
  clampMove,
  createCalendarLocale,
  endOfWeek,
  localToday,
  monthOf,
  orderRange,
  parseInput,
  startOfWeek,
} from './calendarModel'
import type { Constraints, DateRange, IsoDate } from './calendarModel'
import { CalendarMonth } from './CalendarMonth'
import type { ShownRange } from './CalendarMonth'
import {
  ActionButton,
  Actions,
  Card,
  DateInput,
  Field,
  FieldError,
  FieldLabel,
  Fieldset,
  GroupLabel,
  Message,
  Months,
  NavButton,
  Popover,
} from './DateRangePicker.styles'

export interface DateRangePickerProps {
  label: string
  value: DateRange
  /** Called only with a complete valid range or a fully cleared one. */
  onChange: (value: DateRange) => void
  min?: string
  max?: string
  isDateDisabled?: (date: string) => boolean
  minNights?: number
  maxNights?: number
  allowDisabledInside?: boolean
  locale?: string
  /** Overrides the current date, mainly for tests. */
  today?: string
}

type FieldName = 'start' | 'end'

/** Text the user typed, or null while a field shows the committed value. */
type Drafts = Record<FieldName, string | null>
type Errors = Record<FieldName, string | null>

interface CalendarState {
  focused: IsoDate
  /** The first month on screen. */
  view: IsoDate
  pendingStart: IsoDate | null
  hovered: IsoDate | null
}

const NOTHING = { start: null, end: null } as const
const fieldNames = ['start', 'end'] as const
const fieldLabels: Record<FieldName, string> = { start: 'Start date', end: 'End date' }
const TWO_MONTHS_QUERY = '(min-width: 720px)'

const subscribeToWidth = (onChange: () => void) => {
  if (typeof window.matchMedia !== 'function') return () => {}
  const media = window.matchMedia(TWO_MONTHS_QUERY)
  media.addEventListener('change', onChange)
  return () => media.removeEventListener('change', onChange)
}

const hasRoomForTwo = (): boolean =>
  typeof window.matchMedia === 'function' && window.matchMedia(TWO_MONTHS_QUERY).matches

/** Moves the visible months only as far as needed to include the focused date. */
const visibleFrom = (view: IsoDate, focused: IsoDate, count: number): IsoDate => {
  const month = monthOf(focused)
  if (month < view) return month
  return month > addMonths(view, count - 1) ? addMonths(month, 1 - count) : view
}

export const DateRangePicker = ({
  label,
  value,
  onChange,
  min,
  max,
  isDateDisabled,
  minNights,
  maxNights,
  allowDisabledInside = false,
  locale: localeTag,
  today: todayProp,
}: DateRangePickerProps) => {
  assertIso(min, 'min')
  assertIso(max, 'max')
  assertIso(todayProp, 'today')
  assertIso(value.start, 'value.start')
  assertIso(value.end, 'value.end')

  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const fieldsRef = useRef<HTMLDivElement>(null)
  const popoverRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<HTMLElement | null>(null)
  const focusGridRef = useRef(false)

  const locale = useMemo(() => createCalendarLocale(localeTag), [localeTag])
  const monthCount = useSyncExternalStore(subscribeToWidth, hasRoomForTwo, () => false) ? 2 : 1
  const today = todayProp ?? localToday()
  const constraints: Constraints = { min, max, minNights, maxNights, isDateDisabled, allowDisabledInside }

  const [drafts, setDrafts] = useState<Drafts>(NOTHING)
  const [errors, setErrors] = useState<Errors>(NOTHING)
  const [calendar, setCalendar] = useState<CalendarState | null>(null)
  const [announcement, setAnnouncement] = useState('')

  // A new value from the parent replaces whatever was being typed.
  const [known, setKnown] = useState({ start: value.start, end: value.end })
  if (known.start !== value.start || known.end !== value.end) {
    setKnown({ start: value.start, end: value.end })
    setDrafts(NOTHING)
    setErrors(NOTHING)
  }

  const open = calendar !== null
  const pendingStart = calendar?.pendingStart ?? null
  const view = calendar ? visibleFrom(calendar.view, calendar.focused, monthCount) : null
  const focused = calendar?.focused ?? null

  useAnchoredPosition({ open, anchorRef: fieldsRef, floatingRef: popoverRef })

  useLayoutEffect(() => {
    if (!focusGridRef.current || focused === null) return
    focusGridRef.current = false
    popoverRef.current?.querySelector<HTMLElement>(`[data-date="${focused}"]`)?.focus()
  }, [focused, view])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return
      setCalendar(null)
    }
    // Capture, because a dialog around this component stops bubbling.
    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [open])

  const textOf = (field: FieldName, source: Drafts = drafts): string => {
    if (pendingStart !== null) return field === 'start' ? locale.formatInput(pendingStart) : ''
    const committed = value[field]
    return source[field] ?? (committed === null ? '' : locale.formatInput(committed))
  }

  const openCalendar = (opener: HTMLElement) => {
    const start = value.start ?? today
    openerRef.current = opener
    focusGridRef.current = true
    setAnnouncement('')
    setCalendar({ focused: start, view: monthOf(start), pendingStart: null, hovered: null })
  }

  const closeCalendar = () => {
    setCalendar(null)
    openerRef.current?.focus()
  }

  const commit = (range: DateRange) => {
    setDrafts(NOTHING)
    setErrors(NOTHING)
    if (range.start !== value.start || range.end !== value.end) onChange(range)
  }

  /** Returns whether the typed fields are acceptable. `leaving` also reports a missing date. */
  const validateFields = (edited: FieldName, leaving: boolean): boolean => {
    if (pendingStart !== null || (drafts.start === null && drafts.end === null)) return true
    const texts = { start: textOf('start').trim(), end: textOf('end').trim() }
    if (texts.start === '' && texts.end === '') {
      commit(NOTHING)
      return true
    }
    const next: Errors = { start: null, end: null }
    const dates: DateRange = { start: null, end: null }
    for (const field of fieldNames) {
      if (texts[field] === '') {
        if (leaving) next[field] = `Enter ${field === 'start' ? 'a start' : 'an end'} date.`
        continue
      }
      const parsed = parseInput(texts[field], locale)
      if (parsed.ok) dates[field] = parsed.date
      else next[field] = parsed.message
    }
    const { start, end } = dates
    if (start !== null && end !== null) {
      const rejection = checkRange(start, end, constraints, locale.formatShort)
      if (!rejection) {
        commit({ start, end })
        return true
      }
      // Rules about the pair belong to the field just edited. Rules about one date stay with it.
      const single = checkRange(dates[rejection.field] ?? start, null, constraints, locale.formatShort)
      next[single ? rejection.field : edited] = rejection.message
    } else {
      for (const field of fieldNames) {
        const date = dates[field]
        if (date === null) continue
        next[field] = checkRange(date, null, constraints, locale.formatShort)?.message ?? null
      }
    }
    setErrors(next)
    return next.start === null && next.end === null
  }

  const rejectionFor = (date: IsoDate): string | null => {
    const range = pendingStart === null ? { start: date, end: null } : orderRange(pendingStart, date)
    return checkRange(range.start, range.end, constraints, locale.formatShort)?.message ?? null
  }

  const pick = (date: IsoDate) => {
    if (!calendar) return
    const problem = rejectionFor(date)
    if (problem !== null) {
      setAnnouncement(problem)
      focusGridRef.current = true
      setCalendar({ ...calendar, focused: date })
      return
    }
    if (pendingStart === null) {
      setAnnouncement(`Start date ${locale.formatShort(date)}. Choose an end date.`)
      focusGridRef.current = true
      setCalendar({ ...calendar, focused: date, pendingStart: date, hovered: null })
      return
    }
    const range = orderRange(pendingStart, date)
    setAnnouncement(`Selected ${locale.formatShort(range.start)} to ${locale.formatShort(range.end)}.`)
    commit(range)
    closeCalendar()
  }

  const showMonthOf = (current: CalendarState, target: IsoDate) => {
    const nextView = visibleFrom(view ?? current.view, target, monthCount)
    if (nextView !== view) setAnnouncement(locale.formatMonth(monthOf(target)))
    setCalendar({ ...current, focused: target, view: nextView, hovered: null })
  }

  const handleGridKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const date = event.target instanceof HTMLElement ? event.target.dataset.date : undefined
    if (!calendar || date === undefined) return
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      pick(date)
      return
    }
    const moves: Partial<Record<string, () => IsoDate>> = {
      ArrowLeft: () => addDays(date, -1),
      ArrowRight: () => addDays(date, 1),
      ArrowUp: () => addDays(date, -7),
      ArrowDown: () => addDays(date, 7),
      Home: () => startOfWeek(date, locale.firstDay),
      End: () => endOfWeek(date, locale.firstDay),
      PageUp: () => addMonths(date, event.shiftKey ? -12 : -1),
      PageDown: () => addMonths(date, event.shiftKey ? 12 : 1),
    }
    const target = moves[event.key]?.()
    if (target === undefined) return
    event.preventDefault()
    focusGridRef.current = true
    showMonthOf(calendar, clampMove(date, target, constraints))
  }

  const handleRootKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !open || event.nativeEvent.isComposing) return
    // Prevented so a surrounding dialog stays open.
    event.preventDefault()
    closeCalendar()
  }

  const handleRootBlur = (event: FocusEvent<HTMLDivElement>) => {
    const root = event.currentTarget
    if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return
    // Switching windows blurs the page but keeps the active element.
    if (root.contains(document.activeElement)) return
    setCalendar(null)
  }

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>, field: FieldName) => {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      openCalendar(event.currentTarget)
    } else if (event.key === 'Enter' && !validateFields(field, true)) {
      // An invalid date must not submit a surrounding form.
      event.preventDefault()
    }
  }

  const clear = () => {
    setCalendar(null)
    setAnnouncement('Dates cleared.')
    commit(NOTHING)
  }

  const shown = ((): ShownRange | null => {
    if (calendar && pendingStart !== null) {
      const candidate = calendar.hovered ?? calendar.focused
      const previewed = rejectionFor(candidate) === null ? candidate : pendingStart
      return { ...orderRange(pendingStart, previewed), pending: true }
    }
    return value.start !== null && value.end !== null
      ? { start: value.start, end: value.end, pending: false }
      : null
  })()

  const renderNav = (step: 1 | -1) => {
    if (!calendar || view === null) return null
    const lastVisible = addMonths(view, monthCount - 1)
    const blocked =
      step === -1 ? min !== undefined && view <= monthOf(min) : max !== undefined && lastVisible >= monthOf(max)
    const go = () => {
      if (blocked) return
      const nextView = addMonths(view, step)
      const target = clampMove(calendar.focused, addMonths(calendar.focused, step), constraints)
      const visible = visibleFrom(nextView, target, monthCount) === nextView
      setAnnouncement(locale.formatMonth(nextView))
      setCalendar({ ...calendar, view: nextView, focused: visible ? target : nextView, hovered: null })
    }
    return (
      <NavButton
        type="button"
        data-side={step === -1 ? 'previous' : 'next'}
        aria-label={step === -1 ? 'Previous month' : 'Next month'}
        aria-disabled={blocked}
        style={{ gridRow: 1 }}
        onClick={go}
      >
        <span aria-hidden="true">{step === -1 ? '‹' : '›'}</span>
      </NavButton>
    )
  }

  const isEmpty = textOf('start') === '' && textOf('end') === ''

  return (
    <Card
      ref={rootRef}
      role="group"
      aria-labelledby={`${id}-label`}
      onKeyDown={handleRootKeyDown}
      onBlur={handleRootBlur}
    >
      <GroupLabel id={`${id}-label`}>{label}</GroupLabel>
      <Fieldset ref={fieldsRef}>
        {fieldNames.map((field) => (
          <Field key={field}>
            <FieldLabel htmlFor={`${id}-${field}`}>{fieldLabels[field]}</FieldLabel>
            <DateInput
              id={`${id}-${field}`}
              type="text"
              autoComplete="off"
              placeholder={locale.pattern}
              aria-invalid={errors[field] ? true : undefined}
              aria-describedby={errors[field] ? `${id}-${field}-error` : undefined}
              value={textOf(field)}
              onChange={(event) => {
                setCalendar(null)
                setDrafts({ ...drafts, [field]: event.target.value })
              }}
              onKeyDown={(event) => handleInputKeyDown(event, field)}
              onBlur={(event) => {
                const { relatedTarget } = event
                const inside = relatedTarget instanceof Node && rootRef.current?.contains(relatedTarget)
                validateFields(field, !inside)
              }}
            />
            {errors[field] && <FieldError id={`${id}-${field}-error`}>{errors[field]}</FieldError>}
          </Field>
        ))}
        <Actions>
          <ActionButton
            type="button"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={(event) => (open ? closeCalendar() : openCalendar(event.currentTarget))}
          >
            Calendar
          </ActionButton>
          <ActionButton
            type="button"
            aria-disabled={isEmpty}
            onClick={() => {
              if (!isEmpty) clear()
            }}
          >
            Clear
          </ActionButton>
        </Actions>
      </Fieldset>
      <VisuallyHidden role="status" aria-live="polite">
        {announcement}
      </VisuallyHidden>
      {calendar && view !== null && (
        <Popover
          ref={popoverRef}
          role="dialog"
          aria-label={`${label} calendar`}
          tabIndex={-1}
          onKeyDown={handleGridKeyDown}
        >
          <Months>
            {Array.from({ length: monthCount }, (_, index) => {
              const month = addMonths(view, index)
              return (
                <CalendarMonth
                  // Keyed by slot, so changing month keeps focus on the navigation button.
                  key={index === 0 ? 'first' : 'second'}
                  id={id}
                  month={month}
                  locale={locale}
                  range={shown}
                  tabbableDate={calendar.focused}
                  today={today}
                  isUnavailable={(date) => rejectionFor(date) !== null}
                  onPick={pick}
                  onHover={(date) => {
                    if (pendingStart !== null) setCalendar({ ...calendar, hovered: date })
                  }}
                >
                  {index === 0 && renderNav(-1)}
                  {index === monthCount - 1 && renderNav(1)}
                </CalendarMonth>
              )
            })}
          </Months>
          <Message aria-hidden="true">
            {announcement || (pendingStart === null ? 'Choose a start date.' : 'Choose an end date.')}
          </Message>
        </Popover>
      )}
    </Card>
  )
}
