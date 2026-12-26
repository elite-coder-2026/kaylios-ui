import { fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { timedSpan } from '../../core/testEvents'
import type { CalendarEvent, EventCalendarProps } from '../../EventCalendar.types'
import { renderCalendar } from '../testView'

beforeEach(() => {
  // jsdom has no layout, so the rows keep their estimated heights.
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

const timed = (id: string, day: string, hour = '09'): CalendarEvent => ({
  id,
  title: id,
  ...timedSpan(`${day} ${hour}:00`, `${day} ${hour}:30`),
})
const few = [timed('Alpha', '2026-01-05'), timed('Beta', '2026-01-05', '11'), timed('Gamma', '2026-01-20'), timed('Next', '2026-02-03')]
const setup = (props: Partial<EventCalendarProps> = {}) =>
  renderCalendar({ defaultView: 'agenda', defaultDate: '2026-01-05', events: few, ...props })

const agenda = () => screen.getByRole('group', { name: /2026$/ })
const rows = () => within(agenda()).queryAllByRole('listitem')
const cards = () => within(agenda()).queryAllByRole('button')
const focusedTitle = () => document.activeElement?.getAttribute('aria-label')?.split(',')[0]
const stops = () => cards().filter((card) => card.tabIndex === 0).length

describe('agenda', () => {
  it('groups the events of the month by day', () => {
    setup()
    expect(within(agenda()).getAllByRole('heading').map(({ textContent }) => textContent)).toEqual([
      'Monday, January 5, 2026',
      'Tuesday, January 20, 2026',
    ])
    expect(cards().map((card) => card.getAttribute('aria-label')?.split(',')[0])).toEqual(['Alpha', 'Beta', 'Gamma'])
  })

  it('renders only the rows near the screen, and others after scrolling', () => {
    const events = Array.from({ length: 5000 }, (_, index) => timed(`E${index}`, `2026-01-${String((index % 28) + 1).padStart(2, '0')}`))
    setup({ events, defaultDate: '2026-01-01' })
    expect(rows().length).toBeGreaterThan(10)
    expect(rows().length).toBeLessThan(40)
    expect(rows()[0]?.getAttribute('aria-setsize')).toBe('5028')
    agenda().scrollTop = 90_000
    fireEvent.scroll(agenda())
    expect(rows().length).toBeLessThan(40)
    expect(Number(rows().at(-1)?.getAttribute('aria-posinset'))).toBeGreaterThan(2000)
    // The tab stop stays in the document.
    expect(stops()).toBe(1)
  })

  it('starts at the date, and follows it', () => {
    const events = Array.from({ length: 300 }, (_, index) => timed(`E${index}`, `2026-01-${String((index % 30) + 1).padStart(2, '0')}`))
    const { withHandle } = setup({ events, defaultDate: '2026-01-15' })
    // Each day takes a heading of 48 px and ten events of 36 px.
    expect(agenda().scrollTop).toBe(14 * 408)
    withHandle((handle) => handle.goToDate('2026-01-02'))
    expect(agenda().scrollTop).toBe(408)
  })

  it('moves by event, by day and by month with one tab stop', async () => {
    const { user } = setup()
    cards()[0]?.focus()
    await user.keyboard('{ArrowDown}')
    expect(focusedTitle()).toBe('Beta')
    await user.keyboard('{ArrowDown}')
    expect(focusedTitle()).toBe('Gamma')
    await user.keyboard('{ArrowDown}')
    expect(focusedTitle()).toBe('Gamma')
    await user.keyboard('{ArrowLeft}')
    expect(focusedTitle()).toBe('Alpha')
    await user.keyboard('{End}')
    expect(focusedTitle()).toBe('Gamma')
    expect(stops()).toBe(1)
    await user.keyboard('{PageDown}')
    expect(focusedTitle()).toBe('Next')
    await user.keyboard('{PageDown}')
    expect(screen.getByText('No events in this period.')).toBeTruthy()
    expect(document.activeElement).toBe(agenda())
    await user.keyboard('{PageUp}')
    expect(focusedTitle()).toBe('Next')
  })

  it('shows the part of a longer event that falls on each day', () => {
    const night: CalendarEvent = { id: 'Night', title: 'Night', location: 'Lab', ...timedSpan('2026-01-05 22:00', '2026-01-07 03:00') }
    setup({ events: [night] })
    expect(cards().map(({ textContent }) => textContent?.replaceAll(/\s/g, ' '))).toEqual([
      'From 10:00 PMNightLab',
      'All dayNightLab',
      'Until 3:00 AMNightLab',
    ])
    expect(cards()[1]?.getAttribute('aria-label')).toMatch(/January 5, 2026 at 10:00.*January 7, 2026 at 3:00/)
  })

  it('opens details, also for an event far down the list', async () => {
    const events = Array.from({ length: 200 }, (_, index) => timed(`E${index}`, '2026-01-05'))
    const { user, withHandle } = setup({ events })
    withHandle((handle) => handle.openEvent('E150'))
    const dialog = screen.getByRole('dialog', { name: 'E150' })
    await user.click(within(dialog).getByRole('button', { name: 'Close' }))
    expect(focusedTitle()).toBe('E150')
    await user.keyboard('{Enter}')
    expect(screen.getByRole('dialog', { name: 'E150' })).toBeTruthy()
  })

  it('shows loading and errors above the list', () => {
    const { update } = setup({ isLoading: true })
    expect(screen.getAllByText('Loading events').length).toBeGreaterThan(0)
    update({ error: 'Offline' })
    expect(screen.getAllByText('Offline').length).toBeGreaterThan(0)
    expect(cards()).toHaveLength(3)
  })
})
