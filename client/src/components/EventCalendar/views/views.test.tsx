import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { timedSpan } from '../core/testEvents'
import type { CalendarEvent, CalendarView } from '../EventCalendar.types'
import { renderCalendar } from './testView'

beforeEach(() => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  )
})

const VIEWS: CalendarView[] = ['month', 'week', 'day', 'agenda', 'resource']
const resources = [{ id: 'r1', name: 'Room 1' }]
const late: CalendarEvent = { id: 'late', title: 'Late', resourceIds: ['r1'], ...timedSpan('2026-01-15 23:30', '2026-01-15 23:45') }
const setup = (view: CalendarView, events: CalendarEvent[], props = {}) =>
  renderCalendar({ view, events, resources, defaultDate: '2026-01-15', ...props })
const cards = () => screen.queryAllByRole('button', { name: /^(Late|Busy|Long)/ })

describe.each(VIEWS)('%s view', (view) => {
  it('has empty, loading and error states', async () => {
    const onRetry = vi.fn<() => void>()
    const { user, update } = setup(view, [])
    expect(screen.getByText('No events in this period.')).toBeTruthy()
    update({ isLoading: true })
    expect(screen.queryByText('No events in this period.')).toBeNull()
    expect(screen.getByRole('region', { name: 'Calendar' }).getAttribute('aria-busy')).toBe('true')
    update({ error: 'Offline', onRetry, events: [late] })
    expect(cards()).toHaveLength(1)
    await user.click(screen.getByRole('button', { name: 'Try again' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('shows 60 events on one day and an event lasting weeks', () => {
    const busy = Array.from({ length: 60 }, (_, index) => ({ ...late, id: `busy${index}`, title: `Busy ${index}` }))
    const long: CalendarEvent = { id: 'long', title: 'Long', kind: 'allDay', startDate: '2025-12-20', endDate: '2026-02-20' }
    setup(view, [...busy, long])
    expect(cards().some((card) => card.getAttribute('aria-label')?.startsWith('Long'))).toBe(true)
    // Month view folds the rest away, and the agenda renders only what is near the screen.
    if (view !== 'month' && view !== 'agenda') expect(cards()).toHaveLength(61)
    if (view === 'month') expect(screen.getByRole('button', { name: /^5\d more on Thursday, January 15/ })).toBeTruthy()
  })

  it('follows a change of time zone', () => {
    const { update } = setup(view, [late])
    expect(cards()[0]?.getAttribute('aria-label')).toContain('January 15')
    update({ timeZone: 'UTC' })
    const [moved] = cards()
    // January 16 in UTC, which is off screen in the views of a single day.
    if (view === 'day' || view === 'resource') expect(moved).toBeUndefined()
    else expect(moved?.getAttribute('aria-label')).toContain('January 16')
  })

  it('keeps every control named, and one tab stop', () => {
    setup(view, [late])
    for (const element of screen.getAllByRole('button')) {
      expect(element.getAttribute('aria-label') ?? element.textContent).not.toBe('')
    }
    const main = view === 'agenda' ? screen.getByRole('group', { name: 'January 2026' }) : screen.getByRole('grid')
    expect(main.querySelectorAll('[tabindex="0"]')).toHaveLength(1)
  })
})

it('switches between all views while mounted', () => {
  const { update } = setup('month', [late])
  for (const view of [...VIEWS, ...VIEWS.toReversed()]) {
    update({ view })
    expect(cards()).toHaveLength(1)
  }
})
