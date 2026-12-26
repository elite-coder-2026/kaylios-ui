import { act, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { timedSpan } from '../../core/testEvents'
import type { CalendarEvent } from '../../EventCalendar.types'
import { cell, focused, renderCalendar, tabStops } from '../testView'

const timed = (id: string, start: string, end: string): CalendarEvent => ({ id, title: id, ...timedSpan(start, end) })
const setup = (props: Parameters<typeof renderCalendar>[0] = {}) =>
  renderCalendar({ defaultView: 'week', defaultDate: '2026-01-15', ...props })
const cardsIn = (key: string) => within(cell(key)).queryAllByRole('button')
/** Vertical position in hours on a 24-hour axis, and horizontal position in percent. */
const place = (card: HTMLElement | undefined) => {
  const style = card?.parentElement?.style
  const hours = (value = '') => Math.round((Number.parseFloat(value) / 100) * 24 * 100) / 100
  return { top: hours(style?.top), height: hours(style?.height), start: style?.insetInlineStart, width: style?.width }
}
const gutter = () => {
  const header = screen.getByRole('rowheader', { name: 'Schedule' })
  return [...header.children].map((label) => (label.textContent ?? '').replaceAll(/\s/g, ' '))
}

afterEach(() => {
  vi.useRealTimers()
})

describe('columns', () => {
  it('shows a week, or a single day', () => {
    const { update } = setup({ view: 'week' })
    expect(screen.getAllByRole('columnheader')).toHaveLength(8)
    update({ view: 'day' })
    expect(screen.getAllByRole('columnheader').at(-1)?.getAttribute('aria-label')).toBe('Thursday, January 15, 2026')
    expect(screen.getAllByRole('columnheader')).toHaveLength(2)
  })

  it('leaves out hidden weekdays, but shows a hidden day that was asked for', () => {
    const { update } = setup({ view: 'week', hiddenWeekdays: [0, 6] })
    expect(screen.getAllByRole('columnheader')).toHaveLength(6)
    update({ view: 'day', date: '2026-01-17' })
    expect(cell('time:2026-01-17')).toBeTruthy()
  })
})

describe('events', () => {
  it('places events by time, side by side where they overlap', () => {
    setup({ events: [timed('a', '2026-01-15 09:00', '2026-01-15 11:00'), timed('b', '2026-01-15 10:00', '2026-01-15 12:00')] })
    expect(cardsIn('time:2026-01-15').map(place)).toEqual([
      { top: 9, height: 2, start: '0%', width: '50%' },
      { top: 10, height: 2, start: '50%', width: '50%' },
    ])
  })

  it('splits an event at midnight', () => {
    setup({ events: [timed('night', '2026-01-14 22:00', '2026-01-15 03:00')] })
    expect(cardsIn('time:2026-01-14').map(place)).toMatchObject([{ top: 22, height: 2 }])
    expect(cardsIn('time:2026-01-15').map(place)).toMatchObject([{ top: 0, height: 3 }])
    expect(cell('time:2026-01-16').getAttribute('aria-label')).toBe('Friday, January 16, 2026, 0 events')
  })

  it('gives a very short event a visible height', () => {
    setup({ events: [timed('call', '2026-01-15 13:00', '2026-01-15 13:05')] })
    expect(place(cardsIn('time:2026-01-15')[0]).height).toBe(0.5)
  })

  it('puts all-day events in their own row, with overflow', async () => {
    const events = Array.from({ length: 6 }, (_, index): CalendarEvent => ({ id: `d${index}`, title: `d${index}`, kind: 'allDay', startDate: '2026-01-14', endDate: '2026-01-15' }))
    const { user } = setup({ events })
    expect(cardsIn('allDay:2026-01-14').map((card) => card.textContent)).toEqual(['d0', 'd1', 'd2', '+3 more'])
    expect(cardsIn('time:2026-01-14')).toEqual([])
    await user.click(screen.getByRole('button', { name: /^3 more/ }))
    expect(within(screen.getByRole('dialog')).getAllByRole('button')).toHaveLength(6)
  })

  it('says how many events are outside the visible hours', () => {
    setup({
      dayStartHour: 8,
      dayEndHour: 18,
      events: [timed('early', '2026-01-15 05:00', '2026-01-15 06:00'), timed('late', '2026-01-15 20:00', '2026-01-15 21:00')],
    })
    expect(gutter()).toHaveLength(10)
    expect(within(cell('time:2026-01-15')).getByText('1 earlier')).toBeTruthy()
    expect(within(cell('time:2026-01-15')).getByText('1 later')).toBeTruthy()
  })
})

describe('sticky areas', () => {
  it('keeps the header and all-day rows at the top, and the gutter at the side', () => {
    setup()
    const sticky = getComputedStyle(screen.getByRole('rowgroup'))
    expect(sticky.position).toBe('sticky')
    expect(sticky.top).toBe('0px')
    expect(within(screen.getByRole('rowgroup')).getByRole('rowheader', { name: 'All day' })).toBeTruthy()
    expect(getComputedStyle(screen.getByRole('rowheader', { name: 'Schedule' })).position).toBe('sticky')
  })
})

describe('clock changes', () => {
  it('shows 25 hours, and tells the repeated ones apart', () => {
    setup({ defaultDate: '2026-11-01', events: [timed('shift', '2026-11-01 00:00', '2026-11-01 03:00')] })
    expect(gutter()).toHaveLength(25)
    expect(gutter().slice(0, 4)).toEqual(['12 AM', '1:00 AM CDT', '1:00 AM CST', '2 AM'])
    expect(within(cell('time:2026-11-01')).queryByTestId('missing-time')).toBeNull()
    expect(within(cell('time:2026-11-02')).getByTestId('missing-time')).toBeTruthy()
    const height = Number.parseFloat(cardsIn('time:2026-11-01')[0]?.parentElement?.style.height ?? '')
    expect(height).toBeCloseTo((4 / 25) * 100)
  })

  it('marks the missing hour of a 23-hour day', () => {
    setup({ defaultDate: '2026-03-08' })
    expect(gutter()).toHaveLength(24)
    const missing = within(cell('time:2026-03-08')).getByTestId('missing-time')
    expect(Number.parseFloat(missing.style.top)).toBeCloseTo((2 / 24) * 100)
    expect(Number.parseFloat(missing.style.height)).toBeCloseTo((1 / 24) * 100)
    expect(within(cell('time:2026-03-09')).queryByTestId('missing-time')).toBeNull()
  })

  it('writes hours in the style of the locale', () => {
    setup({ locale: 'en-GB' })
    expect(gutter()[14]).toBe('14:00')
  })
})

describe('current time', () => {
  it('draws a line today that moves each minute', () => {
    vi.useFakeTimers()
    vi.setSystemTime('2026-01-15T18:00:30Z')
    setup()
    const line = () => within(cell('time:2026-01-15')).getByTestId('now-line').style.top
    expect(screen.getAllByTestId('now-line')).toHaveLength(1)
    expect(line()).toBe('50%')
    act(() => vi.advanceTimersByTime(30_000))
    expect(Number.parseFloat(line())).toBeCloseTo((721 / 1440) * 100)
  })
})

describe('keyboard', () => {
  it('moves between days and rows from one tab stop', async () => {
    const { user } = setup({ events: [timed('a', '2026-01-16 09:00', '2026-01-16 10:00')] })
    expect(tabStops()).toEqual(['time:2026-01-15'])
    cell('time:2026-01-15').focus()
    await user.keyboard('{ArrowUp}{ArrowRight}')
    expect(focused()).toBe('allDay:2026-01-16')
    await user.keyboard('{ArrowDown}{Enter}')
    expect(focused()).toMatch(/^a/)
    await user.keyboard('{Escape}{Home}')
    expect(focused()).toBe('time:2026-01-11')
  })

  it('moves on to other weeks', async () => {
    const { user } = setup()
    cell('time:2026-01-15').focus()
    await user.keyboard('{End}{ArrowRight}')
    expect(focused()).toBe('time:2026-01-18')
    await user.keyboard('{PageUp}{PageUp}')
    expect(focused()).toBe('time:2026-01-04')
  })
})

describe('scrolling', () => {
  const scroller = () => screen.getByRole('grid').parentElement
  const mockHeight = () => vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(2400)

  it('starts at the business hours, or at 8:00', () => {
    mockHeight()
    const { unmount } = setup()
    expect(scroller()?.scrollTop).toBe(788)
    unmount()
    setup({ businessHours: [{ weekdays: [1], startHour: 6, endHour: 12 }] })
    expect(scroller()?.scrollTop).toBe(588)
  })

  it('scrolls to a time through the ref handle', () => {
    mockHeight()
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { withHandle, update } = setup({ view: 'week' })
    withHandle((handle) => handle.scrollToTime('12:30'))
    expect(scroller()?.scrollTop).toBe(1238)
    withHandle((handle) => handle.scrollToTime('25:00'))
    expect(warn).toHaveBeenCalledOnce()
    expect(scroller()?.scrollTop).toBe(1238)
    update({ view: 'month' })
    withHandle((handle) => handle.scrollToTime('12:30'))
  })
})
