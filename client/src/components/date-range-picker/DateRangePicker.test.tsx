import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  addDays,
  addMonths,
  createCalendarLocale,
  firstDayOfWeek,
  localToday,
  monthGrid,
  nightsBetween,
  parseInput,
  parseIso,
} from './calendarModel'
import type { DateRange } from './calendarModel'
import { DateRangePicker } from './DateRangePicker'
import type { DateRangePickerProps } from './DateRangePicker'

const EMPTY: DateRange = { start: null, end: null }

const setup = (props: Partial<DateRangePickerProps> = {}) => {
  const onChange = vi.fn<(value: DateRange) => void>()
  const Harness = () => {
    const [value, setValue] = useState(props.value ?? EMPTY)
    return (
      <>
        <DateRangePicker
          label="Stay"
          locale="en-US"
          today="2026-01-15"
          {...props}
          value={value}
          onChange={(next) => {
            setValue(next)
            onChange(next)
          }}
        />
        <button type="button">Outside</button>
      </>
    )
  }
  render(<Harness />)
  return { onChange, user: userEvent.setup() }
}

const calendarButton = () => screen.getByRole('button', { name: 'Calendar' })
const openCalendar = () => fireEvent.click(calendarButton())
const day = (date: string): HTMLElement => {
  const cell = document.querySelector<HTMLElement>(`[data-date="${date}"]`)
  if (!cell) throw new Error(`${date} is not shown`)
  return cell
}
const pick = (date: string) => fireEvent.click(day(date))
const press = (key: string, options: object = {}) =>
  fireEvent.keyDown(document.activeElement ?? document.body, { key, ...options })
const focusedDate = () =>
  document.activeElement instanceof HTMLElement ? document.activeElement.dataset.date : undefined
const field = (name: 'Start date' | 'End date') => screen.getByLabelText<HTMLInputElement>(name)
const type = (name: 'Start date' | 'End date', text: string) => {
  fireEvent.change(field(name), { target: { value: text } })
  fireEvent.blur(field(name), { relatedTarget: calendarButton() })
}
const errorOf = (name: 'Start date' | 'End date') =>
  document.getElementById(field(name).getAttribute('aria-describedby') ?? '')?.textContent ?? null

const setRoomForTwo = (matches: boolean) =>
  vi.stubGlobal('matchMedia', () => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  }))

beforeEach(() => setRoomForTwo(false))

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('date arithmetic', () => {
  it('knows leap years and rejects impossible dates', () => {
    const inputs = ['2024-02-29', '2026-02-29', '2000-02-29', '1900-02-29', '2026-02-30', '2026-13-01']
    expect(inputs.map(parseIso)).toEqual(['2024-02-29', null, '2000-02-29', null, null, null])
  })

  it('clamps month ends', () => {
    expect(addMonths('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonths('2024-01-31', 1)).toBe('2024-02-29')
    expect(addMonths('2024-02-29', 12)).toBe('2025-02-28')
    expect(addMonths('2026-01-31', -2)).toBe('2025-11-30')
  })

  it('does not skip or repeat days in daylight saving weeks', () => {
    for (const start of ['2026-03-06', '2026-10-30']) {
      const days = Array.from({ length: 5 }, (_, index) => addDays(start, index))
      expect(new Set(days).size).toBe(5)
      expect(nightsBetween(start, addDays(start, 5))).toBe(5)
    }
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
    expect(monthGrid('2026-03-01', 0).flat().filter(Boolean)).toHaveLength(31)
  })

  it('uses the local time zone only for today', () => {
    vi.useFakeTimers({ now: new Date(2026, 4, 9, 23, 30) })
    expect(localToday()).toBe('2026-05-09')
    vi.setSystemTime(new Date(2026, 4, 9, 0, 30))
    expect(localToday()).toBe('2026-05-09')
  })
})

describe('locales', () => {
  it('reads field order, week start and ISO input', () => {
    const us = createCalendarLocale('en-US')
    const german = createCalendarLocale('de-DE')
    expect([us.pattern, german.pattern]).toEqual(['MM/DD/YYYY', 'DD.MM.YYYY'])
    expect([us.weekdays[0]?.long, german.weekdays[0]?.long]).toEqual(['Sunday', 'Montag'])
    expect(parseInput('3/4/2026', us)).toEqual({ ok: true, date: '2026-03-04' })
    expect(parseInput('3.4.2026', german)).toEqual({ ok: true, date: '2026-04-03' })
    expect(parseInput('2026-03-04', german)).toEqual({ ok: true, date: '2026-03-04' })
  })

  it('falls back to region data without week info', () => {
    const spy = vi.spyOn(Reflect, 'get').mockReturnValue(undefined)
    const days = ['en-US', 'de-DE', 'ar-EG', 'fr'].map(firstDayOfWeek)
    spy.mockRestore()
    expect(days).toEqual([0, 1, 6, 1])
  })

  it('renders the German grid from Monday', () => {
    setup({ locale: 'de-DE' })
    openCalendar()
    expect(screen.getAllByRole('columnheader')[0]?.getAttribute('abbr')).toBe('Montag')
    expect(screen.getByRole('grid', { name: 'Januar 2026' })).toBeTruthy()
  })
})

describe('picking', () => {
  it('picks a range, swaps reversed picks and returns focus', () => {
    const { onChange } = setup()
    openCalendar()
    pick('2026-01-20')
    expect(onChange).not.toHaveBeenCalled()
    expect(field('Start date').value).toBe('01/20/2026')
    pick('2026-01-10')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ start: '2026-01-10', end: '2026-01-20' })
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(calendarButton())
    expect(screen.getByRole('status').textContent).toBe('Selected Jan 10, 2026 to Jan 20, 2026.')
  })

  it('previews on hover and on keyboard focus', () => {
    setup()
    openCalendar()
    pick('2026-01-10')
    fireEvent.pointerEnter(day('2026-01-13'))
    expect(day('2026-01-12').dataset.range).toBe('preview')
    expect(day('2026-01-13').dataset.range).toBe('end')
    press('ArrowRight')
    press('ArrowRight')
    expect(day('2026-01-11').dataset.range).toBe('preview')
    expect(day('2026-01-13').dataset.range).toBeUndefined()
  })

  it('restores the committed value when closed with only a start', () => {
    const { onChange } = setup({ value: { start: '2026-02-03', end: '2026-02-05' } })
    openCalendar()
    expect(focusedDate()).toBe('2026-02-03')
    pick('2026-02-10')
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect([field('Start date').value, field('End date').value]).toEqual(['02/03/2026', '02/05/2026'])
    expect(onChange).not.toHaveBeenCalled()
  })

  it('clears both dates', () => {
    const { onChange } = setup({ value: { start: '2026-02-03', end: '2026-02-05' } })
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(EMPTY)
    expect(field('Start date').value).toBe('')
  })

  it('labels days with range state and availability, and keeps one tab stop', () => {
    setup({
      value: { start: '2026-01-14', end: '2026-01-16' },
      isDateDisabled: (date) => date === '2026-01-20',
    })
    openCalendar()
    expect(day('2026-01-14').getAttribute('aria-label')).toBe('Wednesday, January 14, 2026, range start')
    expect(day('2026-01-15').getAttribute('aria-label')).toBe('Thursday, January 15, 2026, today, in range')
    expect(day('2026-01-20').getAttribute('aria-label')).toBe('Tuesday, January 20, 2026, unavailable')
    expect(document.querySelectorAll('[data-date][tabindex="0"]')).toHaveLength(1)
  })

  it('shows two months when there is room', () => {
    setRoomForTwo(true)
    setup()
    openCalendar()
    expect(screen.getAllByRole('grid')).toHaveLength(2)
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByRole('grid', { name: 'March 2026' })).toBeTruthy()
    expect(document.querySelectorAll('[data-date][tabindex="0"]')).toHaveLength(1)
  })
})

describe('constraints in the grid and typed input', () => {
  const closed = (date: string) => date === '2026-01-15'
  const cases: {
    name: string
    props: Partial<DateRangePickerProps>
    start: string
    end: string
    field: 'Start date' | 'End date'
    message: string
  }[] = [
    { name: 'min', props: { min: '2026-01-05' }, start: '2026-01-04', end: '2026-01-08', field: 'Start date', message: 'Choose Jan 5, 2026 or later.' },
    { name: 'max', props: { max: '2026-01-25' }, start: '2026-01-20', end: '2026-01-26', field: 'End date', message: 'Choose Jan 25, 2026 or earlier.' },
    { name: 'disabled date', props: { isDateDisabled: closed }, start: '2026-01-12', end: '2026-01-15', field: 'End date', message: 'Jan 15, 2026 is unavailable.' },
    { name: 'spanned disabled date', props: { isDateDisabled: closed }, start: '2026-01-12', end: '2026-01-17', field: 'End date', message: 'The range includes Jan 15, 2026, which is unavailable.' },
    { name: 'minimum nights', props: { minNights: 2 }, start: '2026-01-12', end: '2026-01-13', field: 'End date', message: 'Choose at least 2 nights.' },
    { name: 'maximum nights', props: { maxNights: 3 }, start: '2026-01-12', end: '2026-01-16', field: 'End date', message: 'Choose at most 3 nights.' },
  ]

  it.each(cases)('enforces $name', ({ props, start, end, field: name, message }) => {
    const { onChange } = setup(props)
    type('Start date', start)
    type('End date', end)
    expect(errorOf(name)).toBe(message)
    expect(field(name).getAttribute('aria-invalid')).toBe('true')
    expect(field(name).value).toBe(name === 'Start date' ? start : end)

    openCalendar()
    pick(start)
    if (name === 'End date') {
      expect(day(end).getAttribute('aria-disabled')).toBe('true')
      pick(end)
    }
    expect(screen.getByRole('status').textContent).toBe(message)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('allows spanning a disabled date when told to', () => {
    const { onChange } = setup({ isDateDisabled: closed, allowDisabledInside: true })
    openCalendar()
    pick('2026-01-12')
    pick('2026-01-17')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ start: '2026-01-12', end: '2026-01-17' })
  })

  it('disables month buttons at the bounds', () => {
    setup({ min: '2026-01-05', max: '2026-02-10' })
    openCalendar()
    const previous = screen.getByRole('button', { name: 'Previous month' })
    const next = screen.getByRole('button', { name: 'Next month' })
    expect(previous.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(previous)
    expect(screen.getByRole('grid', { name: 'January 2026' })).toBeTruthy()
    next.focus()
    fireEvent.click(next)
    expect(document.activeElement).toBe(next)
    expect(screen.getByRole('status').textContent).toBe('February 2026')
    expect(next.getAttribute('aria-disabled')).toBe('true')
  })
})

describe('typed input', () => {
  it('commits on Enter in locale order or ISO, and only when complete', async () => {
    const { onChange, user } = setup()
    await user.type(field('Start date'), '3/4/2026')
    await user.tab()
    expect(onChange).not.toHaveBeenCalled()
    await user.keyboard('2026-03-09{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ start: '2026-03-04', end: '2026-03-09' })
    expect(field('End date').value).toBe('03/09/2026')
  })

  it.each([
    ['2/30/2026', 'That date does not exist.'],
    ['1/2/26', 'Enter the year with four digits.'],
    ['soon', 'Enter a date as MM/DD/YYYY or YYYY-MM-DD.'],
  ])('keeps %s and explains the problem', (text, message) => {
    setup()
    type('Start date', text)
    expect([field('Start date').value, errorOf('Start date')]).toEqual([text, message])
  })

  it('reports reversed and missing dates, and clears when both are emptied', async () => {
    const { onChange, user } = setup({ value: { start: '2026-01-05', end: '2026-01-08' } })
    type('End date', '1/2/2026')
    expect(errorOf('End date')).toBe('The end date is before the start date.')
    await user.clear(field('End date'))
    await user.click(screen.getByRole('button', { name: 'Outside' }))
    expect(errorOf('End date')).toBe('Enter an end date.')
    await user.clear(field('Start date'))
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith(EMPTY)
  })
})

describe('keyboard', () => {
  it.each([
    ['ArrowLeft', {}, '2026-01-31', '2026-01-30'],
    ['ArrowRight', {}, '2026-01-31', '2026-02-01'],
    ['ArrowUp', {}, '2026-01-03', '2025-12-27'],
    ['ArrowDown', {}, '2026-01-31', '2026-02-07'],
    ['Home', {}, '2026-01-14', '2026-01-11'],
    ['End', {}, '2026-01-14', '2026-01-17'],
    ['PageUp', {}, '2026-03-31', '2026-02-28'],
    ['PageDown', {}, '2024-01-31', '2024-02-29'],
    ['PageUp', { shiftKey: true }, '2024-02-29', '2023-02-28'],
    ['PageDown', { shiftKey: true }, '2026-01-31', '2027-01-31'],
  ])('%s %o moves from %s to %s', (key, options, from, to) => {
    setup({ today: from })
    openCalendar()
    expect(focusedDate()).toBe(from)
    press(key, options)
    expect(focusedDate()).toBe(to)
  })

  it('selects with Enter and Space, and stops at the bounds', () => {
    const { onChange } = setup({ max: '2026-01-17' })
    openCalendar()
    press('Enter')
    press('ArrowDown')
    expect(focusedDate()).toBe('2026-01-17')
    press(' ')
    expect(onChange).toHaveBeenCalledExactlyOnceWith({ start: '2026-01-15', end: '2026-01-17' })
  })

  it('Escape returns focus to the control that opened the calendar', () => {
    setup()
    field('End date').focus()
    press('ArrowDown')
    expect(focusedDate()).toBe('2026-01-15')
    press('Escape')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(field('End date'))
  })

  it('keeps disabled days focusable', () => {
    setup({ isDateDisabled: (date) => date === '2026-01-16' })
    openCalendar()
    press('ArrowRight')
    expect(focusedDate()).toBe('2026-01-16')
    expect(day('2026-01-16').getAttribute('aria-disabled')).toBe('true')
  })
})
