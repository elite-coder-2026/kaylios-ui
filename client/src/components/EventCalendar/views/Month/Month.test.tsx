import { fireEvent, screen, within } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { timedSpan } from '../../core/testEvents'
import type { AllDayEvent, CalendarEvent } from '../../EventCalendar.types'
import { cell, focused, renderCalendar, tabStops } from '../testView'

const allDay = (id: string, startDate: string, endDate: string): AllDayEvent => ({ id, title: id, kind: 'allDay', startDate, endDate })
const timed = (id: string, start: string, end: string): CalendarEvent => ({ id, title: id, ...timedSpan(start, end) })
const many = (count: number, date = '2026-01-14'): CalendarEvent[] =>
  Array.from({ length: count }, (_, index) => timed(`e${index}`, `${date} ${String(9 + (index % 10)).padStart(2, '0')}:00`, `${date} 19:30`))
const setup = (props: Parameters<typeof renderCalendar>[0] = {}) =>
  renderCalendar({ defaultView: 'month', defaultDate: '2026-01-15', ...props })
const cards = (name: RegExp) => screen.getAllByRole('button', { name })
const lane = (card: HTMLElement | undefined) => {
  const { top, width } = card?.parentElement?.style ?? {}
  return { top, width }
}

describe('grid', () => {
  it('shows whole weeks with names, days and event counts', () => {
    setup({ events: many(1) })
    const grid = screen.getByRole('grid', { name: 'January 2026' })
    expect(within(grid).getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'])
    expect(within(grid).getAllByRole('row')).toHaveLength(6)
    expect(cell('day:2026-01-14').getAttribute('aria-label')).toBe('Wednesday, January 14, 2026, 1 event')
    expect(cell('day:2025-12-28').getAttribute('aria-label')).toBe('Sunday, December 28, 2025, 0 events')
  })

  it('leaves out hidden weekdays', () => {
    setup({ hiddenWeekdays: [0, 6], events: [allDay('trip', '2026-01-09', '2026-01-13')] })
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri'])
    expect(cards(/^trip/).map((card) => lane(card).width)).toEqual(['100%', '100%'])
  })
})

describe('lanes', () => {
  it('keeps a multi-day event in one lane across a week, and splits it between weeks', () => {
    setup({ events: [allDay('first', '2026-01-04', '2026-01-08'), allDay('long', '2026-01-06', '2026-01-14')] })
    expect(cards(/^long/).map(lane)).toEqual([
      { top: '1.75rem', width: '500%' },
      { top: '0rem', width: '300%' },
    ])
  })

  it('shows a timed event past midnight as one bar over both days', () => {
    setup({ events: [timed('night', '2026-01-14 22:00', '2026-01-15 03:00')] })
    expect(cards(/^night/).map((card) => lane(card).width)).toEqual(['200%'])
  })
})

describe('overflow', () => {
  it('shows what fits, and lists the whole day in a popover', async () => {
    const { user } = setup({ events: many(55) })
    expect(cards(/^e\d/)).toHaveLength(3)
    const more = screen.getByRole('button', { name: '52 more on Wednesday, January 14, 2026' })
    await user.click(more)
    const popover = screen.getByRole('dialog', { name: 'Events on Wednesday, January 14, 2026' })
    expect(within(popover).getAllByRole('button')).toHaveLength(55)
    expect(more.getAttribute('aria-expanded')).toBe('true')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(more)
  })

  it('closes the popover when its events are gone', async () => {
    const { user, update } = setup({ events: many(6) })
    await user.click(screen.getByRole('button', { name: /^3 more/ }))
    update({ events: many(2) })
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('keyboard', () => {
  it('has one tab stop, on the current date', async () => {
    const { user } = setup({ events: many(6) })
    expect(tabStops()).toEqual(['day:2026-01-15'])
    cell('day:2026-01-15').focus()
    await user.tab()
    expect(screen.getByRole('grid').contains(document.activeElement)).toBe(false)
  })

  it('moves within the month without changing the date', async () => {
    const onDateChange = vi.fn<(date: string) => void>()
    const { user } = setup({ onDateChange })
    cell('day:2026-01-15').focus()
    await user.keyboard('{ArrowRight}{ArrowDown}')
    expect(focused()).toBe('day:2026-01-23')
    await user.keyboard('{Home}')
    expect(focused()).toBe('day:2026-01-18')
    await user.keyboard('{End}{ArrowUp}{ArrowLeft}')
    expect(focused()).toBe('day:2026-01-16')
    expect(tabStops()).toEqual(['day:2026-01-16'])
    expect(onDateChange).not.toHaveBeenCalled()
  })

  it('crosses into other months and keeps focus', async () => {
    const onDateChange = vi.fn<(date: string) => void>()
    const { user } = setup({ defaultDate: '2026-01-31', onDateChange })
    cell('day:2026-01-31').focus()
    await user.keyboard('{ArrowRight}')
    expect(focused()).toBe('day:2026-02-01')
    expect(screen.getByRole('grid', { name: 'February 2026' })).toBeTruthy()
    await user.keyboard('{ArrowUp}')
    expect(focused()).toBe('day:2026-01-25')
    await user.keyboard('{PageDown}{PageDown}')
    expect(focused()).toBe('day:2026-03-25')
    await user.keyboard('{PageUp}')
    expect(focused()).toBe('day:2026-02-25')
    expect(onDateChange.mock.calls.flat()).toEqual(['2026-02-01', '2026-01-25', '2026-02-25', '2026-03-25', '2026-02-25'])
  })

  it('stays put when a controlled date does not follow', async () => {
    const { user } = setup({ date: '2026-01-31' })
    cell('day:2026-01-31').focus()
    await user.keyboard('{ArrowRight}')
    expect(focused()).toBe('day:2026-01-31')
  })

  it('skips hidden weekdays', async () => {
    const { user } = setup({ hiddenWeekdays: [0, 6], defaultDate: '2026-01-16' })
    cell('day:2026-01-16').focus()
    await user.keyboard('{ArrowRight}')
    expect(focused()).toBe('day:2026-01-19')
    await user.keyboard('{ArrowLeft}')
    expect(focused()).toBe('day:2026-01-16')
  })

  it('has a tab stop when the date itself is hidden', () => {
    setup({ hiddenWeekdays: [0, 6], defaultDate: '2026-01-17' })
    expect(tabStops()).toEqual(['day:2026-01-19'])
  })

  it('goes into the events of a day with Enter, and back with Escape', async () => {
    const { user } = setup({ events: [allDay('trip', '2026-01-12', '2026-01-17'), ...many(5, '2026-01-15')] })
    cell('day:2026-01-15').focus()
    await user.keyboard('{Enter}')
    expect(focused()).toBe('trip')
    await user.keyboard('{ArrowDown}')
    expect(focused()).toMatch(/e0$/)
    await user.keyboard('{End}')
    expect(focused()).toBe('+3 more')
    await user.keyboard('{ArrowDown}{Escape}')
    expect(focused()).toBe('day:2026-01-15')
  })

  it('continues from the day that was pressed', () => {
    setup()
    fireEvent.pointerDown(cell('day:2026-01-07'))
    expect(tabStops()).toEqual(['day:2026-01-07'])
  })
})

describe('time zone', () => {
  it('moves timed events between days, and leaves all-day events alone', () => {
    const { update } = setup({ events: [timed('late', '2026-01-14 22:00', '2026-01-14 23:00'), allDay('off', '2026-01-14', '2026-01-15')] })
    expect(cell('day:2026-01-14').textContent).toMatch(/off.*late/)
    update({ timeZone: 'Asia/Tokyo' })
    expect(cell('day:2026-01-14').textContent).toMatch(/off$/)
    expect(cell('day:2026-01-15').textContent).toMatch(/late/)
  })
})
