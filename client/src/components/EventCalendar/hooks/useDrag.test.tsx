import { act, fireEvent, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CHICAGO, NEVER, timedSpan } from '../core/testEvents'
import { EventCalendar } from '../EventCalendar'
import type { CalendarEvent, EventCalendarProps, EventChange, EventDraft } from '../EventCalendar.types'
import { cell, focused, renderCalendar } from '../views/testView'

const HOUR_PX = 20
const TOP_PX = 100

/** Lays out the views: columns of 100 px from x = 100, and in time grids 20 px per hour from y = 100. */
const layOut = (element: HTMLElement): DOMRect => {
  const [area, date = ''] = element.dataset.cell?.split(':') ?? []
  const column = new Date(date).getUTCDay()
  const box = (left: number, top: number, width: number, height: number) => new DOMRect(left, top, width, height)
  if (area === 'time') {
    const scroller = element.closest('[role="grid"]')?.parentElement
    return box(100 + column * 100, TOP_PX - Math.max(0, scroller?.scrollTop ?? 0), 100, HOUR_PX * 24)
  }
  if (area === 'allDay') return box(100 + column * 100, 60, 100, 40)
  if (area === 'day') {
    const week = [...document.querySelectorAll('[role="row"]')].findIndex((row) => row.contains(element)) - 1
    return box(100 + column * 100, 100 + week * 100, 100, 100)
  }
  if (element.getAttribute('role') === 'rowgroup') return box(0, 0, 800, TOP_PX)
  return box(0, 0, 800, 600)
}

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return layOut(this)
  })
  // jsdom has no layout, so it does not scroll elements into view either.
  HTMLElement.prototype.scrollIntoView = vi.fn<() => void>()
})
afterEach(async () => {
  // A drop leaves a timer behind that must not reach the next test.
  if (vi.isFakeTimers()) vi.runOnlyPendingTimers()
  vi.useRealTimers()
  await new Promise((resolve) => setTimeout(resolve))
})

const meeting: CalendarEvent = { id: 'meeting', title: 'Meeting', ...timedSpan('2026-01-15 09:00', '2026-01-15 10:00') }
const other: CalendarEvent = { id: 'other', title: 'Other', ...timedSpan('2026-01-13 09:00', '2026-01-13 10:00') }
const trip: CalendarEvent = { id: 'trip', title: 'Trip', kind: 'allDay', startDate: '2026-01-12', endDate: '2026-01-14' }

const setup = (props: Partial<EventCalendarProps> = {}) => {
  const onEventUpdate = vi.fn<(change: EventChange) => Promise<void>>(async () => {})
  const onEventCreate = vi.fn<(draft: EventDraft) => Promise<void>>(async () => {})
  const calendar = renderCalendar({
    defaultView: 'week',
    defaultDate: '2026-01-15',
    events: [meeting, other, trip],
    onEventUpdate,
    onEventCreate,
    ...props,
  })
  return { ...calendar, onEventUpdate, onEventCreate, updates: () => onEventUpdate.mock.calls.map(([change]) => change.updated) }
}

const card = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title}`) })
const handle = (title: string, edge: 'start' | 'end') => {
  const element = card(title).querySelector(`[data-edge="${edge}"]`)
  if (!element) throw new Error(`No ${edge} handle`)
  return element
}
/** A point in the week of January 11. The weekday counts from Sunday. */
const at = (weekday: number, hour: number) => ({ clientX: 150 + weekday * 100, clientY: TOP_PX + hour * HOUR_PX })
const allDayAt = (weekday: number) => ({ clientX: 150 + weekday * 100, clientY: 80 })
type Point = ReturnType<typeof at>
const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }
const touch = { ...mouse, pointerType: 'touch' }

const press = (target: Element, point: Point, pointer = mouse) => fireEvent.pointerDown(target, { ...pointer, ...point })
const move = (point: Point, pointer = mouse) => fireEvent.pointerMove(window, { ...pointer, ...point })
const release = (point: Point, pointer = mouse) => fireEvent.pointerUp(window, { ...pointer, ...point })
const drag = (target: Element, from: Point, to: Point) => {
  press(target, from)
  move(to)
  release(to)
}
/** Lets saves finish, so that the next change to the same event is sent. */
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)))
const choose = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const field = (label: string) => {
  const input = screen.getByLabelText(label)
  return input instanceof HTMLInputElement ? input.value : ''
}
const preview = () => screen.queryByTestId('drag-preview')
const status = () => (screen.getByRole('status').textContent ?? '').replaceAll(/\s/g, ' ')

describe('moving with the mouse', () => {
  it('snaps, shows the new time, and saves on release', () => {
    const { updates, onEventUpdate } = setup()
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 11.6))
    expect(preview()?.textContent?.replaceAll(/\s/g, ' ')).toBe('11:00 AM – 12:00 PM Meeting')
    expect(onEventUpdate).not.toHaveBeenCalled()
    release(at(5, 11.6))
    expect(updates()).toEqual([{ ...meeting, ...timedSpan('2026-01-16 11:00', '2026-01-16 12:00') }])
    expect(preview()).toBeNull()
  })

  it('does not start before 5 px, and leaves clicks alone', () => {
    const { updates } = setup()
    const onClick = vi.fn<() => void>()
    card('Meeting').addEventListener('click', onClick)
    const from = at(4, 9.5)
    press(card('Meeting'), from)
    move({ ...from, clientX: from.clientX + 4 })
    expect(preview()).toBeNull()
    release(from)
    fireEvent.click(card('Meeting'))
    expect(onClick).toHaveBeenCalledOnce()
    expect(updates()).toEqual([])
  })

  it('swallows the click that follows a drag', () => {
    vi.useFakeTimers()
    setup()
    const onClick = vi.fn<() => void>()
    card('Meeting').addEventListener('click', onClick)
    drag(card('Meeting'), at(4, 9.5), at(4, 12))
    fireEvent.click(card('Meeting'))
    expect(onClick).not.toHaveBeenCalled()
    act(() => vi.runOnlyPendingTimers())
    fireEvent.click(card('Meeting'))
    expect(onClick).toHaveBeenCalledOnce()
  })

  it('does not save an event that is put back', () => {
    const { updates } = setup()
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12))
    move(at(4, 9.5))
    release(at(4, 9.5))
    expect(updates()).toEqual([])
    expect(status()).toBe('Meeting, not changed')
  })

  it('ignores other buttons and other fingers', () => {
    setup()
    press(card('Meeting'), at(4, 9.5), { ...mouse, button: 2 })
    move(at(5, 12))
    expect(preview()).toBeNull()
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12), { ...mouse, pointerId: 2 })
    expect(preview()).toBeNull()
  })

  it('converts between the grid and the all-day row', () => {
    const { updates } = setup()
    drag(card('Meeting'), at(4, 9.5), allDayAt(5))
    drag(card('Trip'), allDayAt(1), at(3, 14.1))
    expect(updates()).toEqual([
      { id: 'meeting', title: 'Meeting', kind: 'allDay', startDate: '2026-01-16', endDate: '2026-01-17' },
      { id: 'trip', title: 'Trip', ...timedSpan('2026-01-14 14:00', '2026-01-14 15:00') },
    ])
  })

  it('moves by whole days in month view', () => {
    const { updates } = setup({ defaultView: 'month' })
    // January 15 is a Thursday in the third week.
    drag(card('Meeting'), { clientX: 550, clientY: 350 }, { clientX: 250, clientY: 450 })
    expect(updates()).toEqual([{ ...meeting, ...timedSpan('2026-01-19 09:00', '2026-01-19 10:00') }])
  })

  it('asks what to change of a repeating event', async () => {
    const daily: CalendarEvent = { ...meeting, recurrence: { frequency: 'daily', interval: 1, end: NEVER } }
    const { onEventUpdate } = setup({ events: [daily] })
    const friday = cell('time:2026-01-16').querySelector('[data-event]')
    if (!friday) throw new Error('No occurrence')
    drag(friday, at(5, 9.5), at(5, 11.5))
    expect(onEventUpdate).not.toHaveBeenCalled()
    // The click that belongs to the drag is swallowed first.
    await settle()
    choose('Save')
    const key = '2026-01-16T15:00:00.000Z'
    expect(onEventUpdate.mock.calls[0]?.[0]).toMatchObject({
      scope: 'one',
      occurrenceKey: key,
      created: null,
      updated: { start: meeting.start, recurrence: { overrides: { [key]: { span: timedSpan('2026-01-16 11:00', '2026-01-16 12:00') } } } },
    })
  })
})

describe('resizing with the mouse', () => {
  it('drags either edge', async () => {
    const { updates } = setup()
    drag(handle('Meeting', 'end'), at(4, 10), at(4, 11.5))
    await settle()
    drag(handle('Meeting', 'start'), at(4, 9), at(4, 8.25))
    drag(handle('Trip', 'end'), allDayAt(2), allDayAt(5))
    expect(updates()).toEqual([
      { ...meeting, ...timedSpan('2026-01-15 09:00', '2026-01-15 11:30') },
      { ...meeting, ...timedSpan('2026-01-15 08:15', '2026-01-15 10:00') },
      { ...trip, endDate: '2026-01-17' },
    ])
  })

  it('has handles only at the true start and end', () => {
    setup({ events: [{ ...meeting, ...timedSpan('2026-01-14 22:00', '2026-01-15 03:00') }] })
    const edges = (date: string) =>
      [...cell(`time:${date}`).querySelectorAll<HTMLElement>('[data-edge]')].map(({ dataset }) => dataset.edge)
    expect(edges('2026-01-14')).toEqual(['start'])
    expect(edges('2026-01-15')).toEqual(['end'])
  })

  it('respects the shortest and longest duration', async () => {
    const { updates } = setup({ minDurationMinutes: 30, maxDurationMinutes: 120 })
    drag(handle('Meeting', 'end'), at(4, 10), at(4, 4))
    await settle()
    drag(handle('Meeting', 'end'), at(4, 10), at(4, 20))
    expect(updates()).toEqual([
      { ...meeting, ...timedSpan('2026-01-15 09:00', '2026-01-15 09:30') },
      { ...meeting, ...timedSpan('2026-01-15 09:00', '2026-01-15 11:00') },
    ])
  })
})

describe('creating with the mouse', () => {
  it('opens the editor for the dragged slots, or the dragged days', async () => {
    const { onEventCreate } = setup({ slotMinutes: 30 })
    drag(cell('time:2026-01-14'), at(3, 13.2), at(3, 14.8))
    expect([field('Start date'), field('Start time'), field('End time')]).toEqual(['01/14/2026', '1:00 PM', '3:00 PM'])
    await settle()
    choose('Cancel')
    drag(cell('allDay:2026-01-14'), allDayAt(3), allDayAt(4))
    expect([field('Start date'), field('End date')]).toEqual(['01/14/2026', '01/15/2026'])
    expect(onEventCreate).not.toHaveBeenCalled()
  })

  it('does nothing on a click', () => {
    const { onEventCreate } = setup()
    press(cell('time:2026-01-14'), at(3, 13))
    release(at(3, 13))
    expect(onEventCreate).not.toHaveBeenCalled()
  })
})

describe('touch', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  it('starts after a hold of 200 ms, and then keeps the page still', () => {
    const { updates } = setup()
    const touchMove = () => fireEvent.touchMove(card('Meeting'))
    press(card('Meeting'), at(4, 9.5), touch)
    act(() => vi.advanceTimersByTime(199))
    expect(preview()).toBeNull()
    expect(touchMove()).toBe(true)
    act(() => vi.advanceTimersByTime(1))
    expect(preview()).not.toBeNull()
    expect(touchMove()).toBe(false)
    move(at(5, 9.5), touch)
    release(at(5, 9.5), touch)
    expect(updates()).toHaveLength(1)
    expect(touchMove()).toBe(true)
  })

  it('leaves an early movement to scrolling', () => {
    const { updates } = setup()
    press(card('Meeting'), at(4, 9.5), touch)
    move(at(4, 11), touch)
    act(() => vi.advanceTimersByTime(500))
    expect(preview()).toBeNull()
    release(at(4, 11), touch)
    expect(updates()).toEqual([])
  })
})

describe('cancelling', () => {
  const windowListeners = () => {
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const open = (calls: unknown[][]) => calls.filter(([type]) => /^(pointer|key|blur|context|click)/.test(String(type))).length
    return () => ({ added: open(added.mock.calls), left: open(added.mock.calls) - open(removed.mock.calls) })
  }

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['pointercancel', () => fireEvent.pointerCancel(window, mouse)],
    ['window blur', () => fireEvent.blur(window)],
  ])('changes nothing on %s, and removes its listeners', (_, cancel) => {
    const { updates } = setup()
    const count = windowListeners()
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12))
    expect(preview()).not.toBeNull()
    cancel()
    expect(preview()).toBeNull()
    expect(count().added).toBeGreaterThan(0)
    expect(count().left).toBe(0)
    move(at(5, 14))
    release(at(5, 14))
    expect(preview()).toBeNull()
    expect(updates()).toEqual([])
    expect(status()).toBe('Meeting, cancelled')
  })

  it('removes its listeners and timers after a drop, and when unmounted during a drag', () => {
    vi.useFakeTimers()
    const { unmount, onEventUpdate } = setup()
    const count = windowListeners()
    drag(card('Meeting'), at(4, 9.5), at(5, 12))
    act(() => vi.runOnlyPendingTimers())
    expect(count().left).toBe(0)
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12))
    unmount()
    expect(count().left).toBe(0)
    expect(vi.getTimerCount()).toBe(0)
    expect(onEventUpdate).toHaveBeenCalledOnce()
  })

  it('ends when the event is deleted, or the screen changes', () => {
    const { update, updates } = setup({ view: 'week' })
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12))
    update({ events: [other] })
    expect(preview()).toBeNull()
    expect(status()).toBe('Meeting can no longer be changed')
    press(card('Other'), at(2, 9.5))
    move(at(5, 12))
    expect(preview()).not.toBeNull()
    update({ events: [other], timeZone: 'Asia/Tokyo' })
    expect(preview()).toBeNull()
    release(at(5, 12))
    expect(updates()).toEqual([])
  })
})

describe('rules', () => {
  it.each<[string, Partial<EventCalendarProps>]>([
    ['the calendar is read-only', { readOnly: true }],
    ['the host says no', { canChange: () => false, canCreate: () => false }],
    ['there is nothing to save with', { onEventUpdate: undefined, onEventCreate: undefined }],
  ])('does not start when %s', (_, props) => {
    setup(props)
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12))
    expect(preview()).toBeNull()
    release(at(5, 12))
    press(cell('time:2026-01-14'), at(3, 13))
    move(at(3, 15))
    expect(preview()).toBeNull()
    expect(card('Meeting').querySelector('[data-edge]')).toBeNull()
  })

  it('leaves read-only events alone', () => {
    setup({ events: [{ ...meeting, readOnly: true }] })
    press(card('Meeting'), at(4, 9.5))
    move(at(5, 12))
    expect(preview()).toBeNull()
  })

  it('refuses a drop where the host does not allow it', () => {
    const noon = Date.parse(timedSpan('2026-01-15 12:00', '2026-01-15 13:00').start)
    const { updates } = setup({ canChange: (_, span) => span.kind === 'timed' && Date.parse(span.start) < noon })
    press(card('Meeting'), at(4, 9.5))
    move(at(4, 15))
    expect(preview()?.textContent).toMatch(/^Not allowed/)
    release(at(4, 15))
    expect(updates()).toEqual([])
    expect(status()).toMatch(/^Meeting was not moved. Not allowed/)
  })
})

describe('keyboard', () => {
  it('moves and resizes an event, and saves with Enter', async () => {
    const { user, updates } = setup()
    card('Meeting').focus()
    await user.keyboard('m')
    expect(status()).toMatch(/^Moving Meeting/)
    await user.keyboard('{ArrowRight}{ArrowDown}{Shift>}{ArrowDown}{ArrowDown}{/Shift}')
    expect(status()).toBe('Friday, January 16, 2026, 9:15 – 10:45 AM')
    expect(updates()).toEqual([])
    await user.keyboard('{Enter}')
    expect(updates()).toEqual([{ ...meeting, ...timedSpan('2026-01-16 09:15', '2026-01-16 10:45') }])
    expect(preview()).toBeNull()
  })

  it('converts with A', async () => {
    const { user, updates } = setup()
    card('Trip').focus()
    await user.keyboard('ma{Enter}')
    expect(updates()).toEqual([{ id: 'trip', title: 'Trip', ...timedSpan('2026-01-12 08:00', '2026-01-12 09:00') }])
  })

  it.each(['{Escape}', '{Tab}'])('cancels with %s', async (key) => {
    const { user, updates } = setup()
    card('Meeting').focus()
    await user.keyboard(`m{ArrowRight}${key}`)
    expect(preview()).toBeNull()
    expect(updates()).toEqual([])
    if (key === '{Escape}') expect(document.activeElement).toBe(card('Meeting'))
  })

  it('creates with N, or by selecting with Shift and an arrow', async () => {
    const { user, onEventCreate } = setup()
    cell('time:2026-01-15').focus()
    await user.keyboard('n{ArrowDown}{Enter}')
    await user.keyboard('Lunch')
    choose('Save')
    expect(onEventCreate).toHaveBeenLastCalledWith({ title: 'Lunch', ...timedSpan('2026-01-15 08:15', '2026-01-15 09:15') })
    cell('allDay:2026-01-15').focus()
    await user.keyboard('{Shift>}{ArrowRight}{/Shift}{Enter}')
    await user.keyboard('Trip 2')
    choose('Save')
    expect(onEventCreate).toHaveBeenLastCalledWith({ title: 'Trip 2', kind: 'allDay', startDate: '2026-01-15', endDate: '2026-01-17' })
  })

  it('follows an event to another week, and keeps focus in the grid', async () => {
    const { user, updates } = setup()
    card('Meeting').focus()
    await user.keyboard('m{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(cell('time:2026-01-18').contains(preview())).toBe(true)
    await user.keyboard('{Enter}')
    expect(updates()).toEqual([{ ...meeting, ...timedSpan('2026-01-18 09:00', '2026-01-18 10:00') }])
    expect(focused()).toBe('time:2026-01-18')
  })

  it('returns focus to the event after it moves to another day, also in Strict Mode', async () => {
    const Host = () => {
      const [events, setEvents] = useState<CalendarEvent[]>([meeting])
      const save = async ({ updated }: EventChange) => setEvents([updated])
      return <EventCalendar events={events} onEventUpdate={save} defaultView="week" defaultDate="2026-01-15" timeZone={CHICAGO} />
    }
    render(<Host />, { wrapper: StrictMode })
    const user = userEvent.setup()
    card('Meeting').focus()
    await user.keyboard('m{ArrowRight}{Enter}')
    expect(cell('time:2026-01-16').contains(card('Meeting'))).toBe(true)
    expect(document.activeElement).toBe(card('Meeting'))
  })
})

describe('while dragging', () => {
  it('does not render events that are not affected', () => {
    const rendered: string[] = []
    const renderEvent: EventCalendarProps['renderEvent'] = ({ event }) => {
      rendered.push(event.id)
      return event.title
    }
    setup({ renderEvent })
    rendered.length = 0
    press(card('Meeting'), at(4, 9.5))
    for (const hour of [11, 12, 13, 14]) move(at(5, hour))
    // The dragged event itself renders once, to fade out.
    expect(rendered).toEqual(['meeting'])
  })

  it('scrolls near an edge, and follows the content', () => {
    vi.useFakeTimers()
    const { updates } = setup()
    const scroller = screen.getByRole('grid').parentElement
    if (!scroller) throw new Error('No scroller')
    scroller.scrollTop = 0
    press(card('Meeting'), at(4, 9.5))
    move({ ...at(4, 0), clientY: 595 })
    act(() => vi.advanceTimersByTime(200))
    expect(scroller.scrollTop).toBeGreaterThan(50)
    fireEvent.keyDown(window, { key: 'Escape' })
    const stopped = scroller.scrollTop
    act(() => vi.advanceTimersByTime(200))
    expect(scroller.scrollTop).toBe(stopped)
    expect(updates()).toEqual([])
  })
})

it('announces a save that fails', async () => {
  setup({ onEventUpdate: async () => Promise.reject(new Error('Offline')) })
  drag(card('Meeting'), at(4, 9.5), at(5, 12))
  await act(async () => {})
  expect(status()).toBe('Meeting could not be saved')
})

it('warns about a step that cannot be used', () => {
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
  setup({ slotMinutes: 0 })
  expect(warn.mock.calls[0]?.[0]).toMatch(/slotMinutes/)
})
