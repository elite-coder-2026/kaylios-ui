import { act, fireEvent, render, screen } from '@testing-library/react'
import { createRef, StrictMode, useState } from 'react'
import { ThemeProvider } from 'styled-components'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { darkTheme, EventCalendar, lightTheme } from '.'
import type { AllDayEvent, CalendarRange, CalendarView, EventCalendarHandle, EventCalendarProps } from '.'

type Props = Partial<EventCalendarProps>

const setup = (props: Props = {}) => {
  const ref = createRef<EventCalendarHandle>()
  const element = (changes: Props = {}) => (
    <EventCalendar events={[]} ref={ref} timeZone="America/Chicago" locale="en-US" {...props} {...changes} />
  )
  const view = render(element())
  const handle = (): EventCalendarHandle => {
    if (!ref.current) throw new Error('No handle')
    return ref.current
  }
  return { ...view, handle, update: (changes: Props) => view.rerender(element(changes)) }
}
const title = () => screen.getByRole('heading', { level: 2 }).textContent
const click = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const chooseView = (name: string) => {
  fireEvent.click(screen.getByRole('combobox', { name: /^View/ }))
  fireEvent.click(screen.getByRole('option', { name }))
}

beforeEach(() => {
  vi.useFakeTimers()
  // 23:30 on January 15 in Chicago, and already January 16 in UTC.
  vi.setSystemTime('2026-01-16T05:30:00Z')
})
afterEach(() => {
  vi.useRealTimers()
})

describe('uncontrolled', () => {
  it('starts in month view', () => {
    setup()
    expect(title()).toBe('January 2026')
  })

  it('starts today in the shown time zone', () => {
    setup({ defaultView: 'day' })
    expect(title()).toBe('Thursday, January 15, 2026')
  })

  it('moves with the toolbar and reports each change', () => {
    const onDateChange = vi.fn<(date: string) => void>()
    const onViewChange = vi.fn<(view: CalendarView) => void>()
    setup({ defaultDate: '2026-01-31', onDateChange, onViewChange })
    expect(title()).toBe('January 2026')
    click('Next month')
    expect(title()).toBe('February 2026')
    expect(onDateChange).toHaveBeenLastCalledWith('2026-02-28')
    chooseView('Week')
    expect(onViewChange).toHaveBeenCalledExactlyOnceWith('week')
    expect(title()).toMatch(/^Feb 22\s–\s28, 2026$/)
    click('Previous week')
    expect(onDateChange).toHaveBeenLastCalledWith('2026-02-21')
    click('Today')
    expect(onDateChange).toHaveBeenLastCalledWith('2026-01-15')
    click('Today')
    expect(onDateChange).toHaveBeenCalledTimes(3)
  })

  it('falls back to a view that is available', () => {
    const { update } = setup({ defaultView: 'week', defaultDate: '2026-01-15', availableViews: ['week', 'day'] })
    update({ availableViews: ['day'] })
    expect(title()).toBe('Thursday, January 15, 2026')
  })
})

describe('controlled', () => {
  it('asks for changes and shows only what the props say', () => {
    const onDateChange = vi.fn<(date: string) => void>()
    const onViewChange = vi.fn<(view: CalendarView) => void>()
    const { update } = setup({ view: 'month', date: '2026-01-15', onDateChange, onViewChange })
    click('Next month')
    chooseView('Day')
    expect(onDateChange).toHaveBeenCalledExactlyOnceWith('2026-02-15')
    expect(onViewChange).toHaveBeenCalledExactlyOnceWith('day')
    expect(title()).toBe('January 2026')
    update({ view: 'day', date: '2026-02-15' })
    expect(title()).toBe('Sunday, February 15, 2026')
  })

  it('can control the date and leave the view to the calendar', () => {
    const Harness = () => {
      const [date, setDate] = useState('2026-01-15')
      return <EventCalendar events={[]} locale="en-US" timeZone="UTC" date={date} onDateChange={setDate} defaultView="day" />
    }
    render(<Harness />)
    click('Next day')
    expect(title()).toBe('Friday, January 16, 2026')
    chooseView('Month')
    expect(title()).toBe('January 2026')
  })
})

describe('ref handle', () => {
  it('moves the calendar, also several times before a render', () => {
    const { handle } = setup({ defaultView: 'day', defaultDate: '2026-03-01' })
    act(() => {
      handle().next()
      handle().next()
      handle().previous()
    })
    expect(title()).toBe('Monday, March 2, 2026')
    act(() => handle().goToDate('2026-12-25'))
    expect(title()).toBe('Friday, December 25, 2026')
    act(() => handle().goToToday())
    expect(title()).toBe('Thursday, January 15, 2026')
  })

  it('warns about a date that does not exist, and stays', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { handle } = setup({ defaultView: 'day', defaultDate: '2026-03-01' })
    act(() => handle().goToDate('2026-02-30'))
    expect(title()).toBe('Sunday, March 1, 2026')
    expect(warn).toHaveBeenCalledExactlyOnceWith(expect.stringContaining('2026-02-30'))
  })
})

describe('onRangeChange', () => {
  it('fires on mount and then only when the range changes', () => {
    const onRangeChange = vi.fn<(range: CalendarRange) => void>()
    const { handle, update } = setup({ defaultView: 'week', defaultDate: '2026-03-10', onRangeChange })
    expect(onRangeChange).toHaveBeenCalledExactlyOnceWith({
      startDate: '2026-03-08',
      endDate: '2026-03-15',
      start: '2026-03-08T06:00:00.000Z',
      end: '2026-03-15T05:00:00.000Z',
    })
    act(() => handle().goToDate('2026-03-12'))
    update({ locale: 'en-GB', weekStartsOn: 0 })
    expect(onRangeChange).toHaveBeenCalledTimes(1)
    update({ weekStartsOn: 1 })
    expect(onRangeChange).toHaveBeenLastCalledWith(expect.objectContaining({ startDate: '2026-03-09' }))
    update({ weekStartsOn: 1, timeZone: 'Asia/Tokyo' })
    expect(onRangeChange).toHaveBeenLastCalledWith(expect.objectContaining({ start: '2026-03-08T15:00:00.000Z' }))
    expect(onRangeChange).toHaveBeenCalledTimes(3)
  })

  it('fires once under Strict Mode', () => {
    const onRangeChange = vi.fn<(range: CalendarRange) => void>()
    render(<EventCalendar events={[]} onRangeChange={onRangeChange} />, { wrapper: StrictMode })
    expect(onRangeChange).toHaveBeenCalledOnce()
  })
})

describe('settings', () => {
  it('formats in the locale and starts weeks by its custom', () => {
    setup({ locale: 'de-DE', defaultView: 'week', defaultDate: '2026-01-15' })
    expect(title()).toMatch(/^12\.\s?–\s?18\. Jan\. 2026$/)
  })

  it('warns once about unusable props and falls back', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { update } = setup({ timeZone: 'Mars/Olympus', locale: 'not a locale', date: '2026-02-30' })
    update({})
    expect(warn).toHaveBeenCalledOnce()
    const message = String(warn.mock.calls[0]?.[0])
    for (const part of ['Mars/Olympus', 'not a locale', '2026-02-30']) expect(message).toContain(part)
    expect(screen.getByRole('heading', { level: 2 })).toBeTruthy()
  })

  it('moves "today" at midnight in the shown time zone', () => {
    setup({ defaultView: 'day' })
    act(() => vi.advanceTimersByTime(30 * 60_000))
    click('Today')
    expect(title()).toBe('Friday, January 16, 2026')
  })

  it('stops its clock when it unmounts', () => {
    const { unmount } = setup()
    expect(vi.getTimerCount()).toBeGreaterThan(0)
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('toolbar and announcements', () => {
  it('lets the host replace the toolbar', () => {
    setup({
      defaultDate: '2026-01-15',
      renderToolbar: ({ title: heading, onNext }) => (
        <button type="button" onClick={onNext}>
          {heading}
        </button>
      ),
    })
    click('January 2026')
    expect(screen.getByRole('button').textContent).toBe('February 2026')
  })

  it('announces view and range changes, but not the first render', () => {
    setup({ defaultDate: '2026-01-15' })
    const region = screen.getByRole('status')
    expect(region.textContent).toBe('')
    click('Next month')
    expect(region.textContent).toBe('Month view, February 2026')
    chooseView('Day')
    expect(region.textContent).toBe('Day view, Sunday, February 15, 2026')
  })
})

describe('events', () => {
  const event = (id: string, changes: Partial<AllDayEvent> = {}): AllDayEvent => ({
    id,
    title: id,
    kind: 'allDay',
    startDate: '2026-01-15',
    endDate: '2026-01-16',
    ...changes,
  })
  const names = () => screen.queryAllByRole('button', { name: /all day/ }).map((card) => card.textContent)

  it('skips events it cannot show, and warns once', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const events = [event('good'), event('good'), event('backwards', { endDate: '2026-01-01' })]
    const { update } = setup({ events })
    update({ events: [...events] })
    expect(names()).toEqual(['good'])
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0]?.[0]).toMatch(/"good".*\n.*"backwards"/)
  })

  it('follows the events prop', () => {
    const { update } = setup({ events: [event('one')] })
    update({ events: [event('two')] })
    expect(names()).toEqual(['two'])
  })

  it.each(['month', 'week', 'day'] as const)('has empty, loading and error states in %s view', (view) => {
    const onRetry = vi.fn<() => void>()
    const { update } = setup({ view })
    expect(screen.getByText('No events in this period.')).toBeTruthy()
    update({ isLoading: true })
    expect(screen.queryByText('No events in this period.')).toBeNull()
    expect(screen.getByRole('region', { name: 'Calendar' }).getAttribute('aria-busy')).toBe('true')
    expect(screen.getByRole('status').textContent).toBe('Loading events')
    update({ error: 'Offline', onRetry, events: [event('kept')] })
    expect(screen.getByRole('status').textContent).toBe('Offline')
    expect(names()).toEqual(['kept'])
    click('Try again')
    expect(onRetry).toHaveBeenCalledOnce()
  })

  it('marks events that share an attendee at the same time', () => {
    const attendees = [{ id: 'ana', name: 'Ana', status: 'accepted' as const }]
    setup({ events: [event('a', { attendees }), event('b', { attendees }), event('c')] })
    expect(screen.getAllByRole('button', { name: /has a conflict/ })).toHaveLength(2)
  })
})

describe('theme', () => {
  const background = () => getComputedStyle(screen.getByRole('region', { name: 'Calendar' })).colorScheme

  it('uses the light theme without a provider, and the host theme with one', () => {
    const { unmount } = setup()
    expect(background()).toBe(lightTheme.colorScheme)
    unmount()
    render(
      <ThemeProvider theme={{ eventCalendar: darkTheme }}>
        <EventCalendar events={[]} />
      </ThemeProvider>,
    )
    expect(background()).toBe(darkTheme.colorScheme)
  })
})
