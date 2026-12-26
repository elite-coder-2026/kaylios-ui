import { act, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { timedSpan } from '../../core/testEvents'
import type { CalendarEvent, EventCalendarProps, EventChange, EventDraft } from '../../EventCalendar.types'
import { cell, focused, renderCalendar, tabStops } from '../testView'

const HOUR_PX = 20
const TOP_PX = 100

/** Columns of 100 px from x = 100, and 20 px per hour from y = 100. */
const layOut = (element: HTMLElement): DOMRect => {
  const [area = ''] = element.dataset.cell?.split(':') ?? []
  const [kind, column] = area.split('-')
  if (kind === 'time') {
    const scroller = element.closest('[role="grid"]')?.parentElement
    return new DOMRect(100 + Number(column) * 100, TOP_PX - Math.max(0, scroller?.scrollTop ?? 0), 100, HOUR_PX * 24)
  }
  if (element.getAttribute('role') === 'rowgroup') return new DOMRect(0, 0, 800, TOP_PX)
  return new DOMRect(0, 0, 800, 600)
}
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    return layOut(this)
  })
  HTMLElement.prototype.scrollIntoView = vi.fn<() => void>()
})
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve)))
afterEach(settle)

const rooms = [
  { id: 'atlas', name: 'Atlas' },
  { id: 'room: 2', name: 'Borealis' },
]
const [ATLAS, BOREALIS, UNASSIGNED] = [0, 1, 2]
const timed = (id: string, resourceIds: string[], start = '09:00', end = '10:00'): CalendarEvent => ({
  id,
  title: id,
  resourceIds,
  ...timedSpan(`2026-01-15 ${start}`, `2026-01-15 ${end}`),
})
const setup = (props: Partial<EventCalendarProps> = {}) => {
  const onEventUpdate = vi.fn<(change: EventChange) => Promise<void>>(async () => {})
  const onEventCreate = vi.fn<(draft: EventDraft) => Promise<void>>(async () => {})
  const calendar = renderCalendar({
    defaultView: 'resource',
    defaultDate: '2026-01-15',
    resources: rooms,
    events: [timed('Review', ['atlas']), timed('Lunch', [], '12:00', '13:00')],
    onEventUpdate,
    onEventCreate,
    ...props,
  })
  return { ...calendar, onEventUpdate, onEventCreate, patches: () => onEventUpdate.mock.calls.map(([{ patch }]) => patch) }
}

const column = (index: number) => cell(`time-${index}:2026-01-15`)
const inColumn = (index: number) =>
  within(column(index)).queryAllByRole('button').map((card) => card.getAttribute('aria-label')?.split(',')[0])
const card = (title: string) => screen.getByRole('button', { name: new RegExp(`^${title},`) })
const at = (index: number, hour: number) => ({ clientX: 150 + index * 100, clientY: TOP_PX + hour * HOUR_PX })
const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }
const hold = (target: Element, from: ReturnType<typeof at>, to: ReturnType<typeof at>) => {
  fireEvent.pointerDown(target, { ...mouse, ...from })
  fireEvent.pointerMove(window, { ...mouse, ...to })
}
const drag = (target: Element, from: ReturnType<typeof at>, to: ReturnType<typeof at>) => {
  hold(target, from, to)
  fireEvent.pointerUp(window, { ...mouse, ...to })
}

describe('columns', () => {
  it('has one per resource, and one for unassigned events', () => {
    setup({ events: [timed('Both', ['atlas', 'room: 2']), timed('Lunch', []), timed('Lost', ['gone'])] })
    expect(screen.getAllByRole('columnheader').map((header) => header.textContent)).toEqual(['', 'Atlas', 'Borealis', 'Unassigned'])
    expect([inColumn(ATLAS), inColumn(BOREALIS), inColumn(UNASSIGNED)]).toEqual([['Both'], ['Both'], ['Lost', 'Lunch']])
    expect(column(ATLAS).getAttribute('aria-label')).toBe('Atlas, Thursday, January 15, 2026, 1 event')
  })

  it('offers the view only when there are resources, and shows changed ones', async () => {
    const { user, update } = setup()
    update({ resources: [{ id: 'new', name: 'New room' }] })
    expect(inColumn(1)).toEqual(['Review', 'Lunch'])
    expect(tabStops()).toHaveLength(1)
    update({ resources: [] })
    await user.click(screen.getByRole('combobox', { name: /^View/ }))
    expect(screen.getAllByRole('option').map(({ textContent }) => textContent)).toEqual(['Month', 'Week', 'Day', 'Agenda'])
  })

  it('keeps all-day events and their overflow apart', async () => {
    const holiday = (id: string, resourceIds: string[]): CalendarEvent => ({
      id,
      title: id,
      resourceIds,
      kind: 'allDay',
      startDate: '2026-01-14',
      endDate: '2026-01-17',
    })
    const { user } = setup({ events: [...['A', 'B', 'C', 'D', 'E'].map((id) => holiday(id, ['atlas'])), holiday('F', [])] })
    const allDay = (index: number) => within(cell(`allDay-${index}:2026-01-15`)).queryAllByRole('button')
    expect([allDay(0).length, allDay(1).length, allDay(2).length]).toEqual([4, 0, 1])
    await user.click(screen.getByRole('button', { name: /^2 more/ }))
    const list = screen.getByRole('dialog', { name: 'Events on Thursday, January 15, 2026, Atlas' })
    expect(within(list).getAllByRole('listitem')).toHaveLength(5)
  })
})

describe('keyboard', () => {
  it('moves between resources and days with one tab stop', async () => {
    const { user } = setup()
    expect(tabStops()).toEqual(['time-0:2026-01-15'])
    column(ATLAS).focus()
    await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}')
    expect(focused()).toBe('time-2:2026-01-15')
    await user.keyboard('{Home}{ArrowUp}')
    expect(focused()).toBe('allDay-0:2026-01-15')
    await user.keyboard('{ArrowDown}{End}{PageDown}')
    expect(focused()).toBe('time-2:2026-01-16')
    expect(tabStops()).toEqual(['time-2:2026-01-16'])
  })

  it('reassigns in move mode, and says where the event is', async () => {
    const { user, onEventUpdate, patches } = setup()
    // Stays unsaved, so that the calendar goes on showing its own copy.
    onEventUpdate.mockReturnValue(new Promise(() => {}))
    card('Review').focus()
    await user.keyboard('m{ArrowRight}')
    expect(within(column(BOREALIS)).getByTestId('drag-preview')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toMatch(/Borealis$/)
    await user.keyboard('{Enter}')
    expect(patches()).toEqual([{ details: { resourceIds: ['room: 2'] } }])
    expect(inColumn(BOREALIS)).toEqual(['Review'])
    expect(focused()).toContain('Review')
  })

  it('creates in the resource of the cell', async () => {
    const { user, onEventCreate } = setup()
    column(BOREALIS).focus()
    await user.keyboard('n{Enter}')
    await user.type(screen.getByLabelText('Title'), 'Workshop')
    await user.click(screen.getByRole('button', { name: 'Save' }))
    expect(onEventCreate.mock.calls[0]?.[0].resourceIds).toEqual(['room: 2'])
  })
})

describe('dragging', () => {
  it('reassigns between columns, and can change the time as well', async () => {
    const { patches } = setup()
    drag(card('Review'), at(ATLAS, 9.5), at(BOREALIS, 9.5))
    // The host of this test stores nothing, so the event goes back to where it was.
    await settle()
    drag(card('Review'), at(ATLAS, 9.5), at(BOREALIS, 11.5))
    expect(patches()).toEqual([
      { details: { resourceIds: ['room: 2'] } },
      { span: timedSpan('2026-01-15 11:00', '2026-01-15 12:00'), details: { resourceIds: ['room: 2'] } },
    ])
  })

  it('moves in time without touching the resources', () => {
    const { patches } = setup()
    drag(card('Review'), at(ATLAS, 9.5), at(ATLAS, 11.5))
    expect(patches()).toEqual([{ span: timedSpan('2026-01-15 11:00', '2026-01-15 12:00') }])
  })

  it('assigns and unassigns, and keeps the other resources', async () => {
    const { patches, update } = setup()
    drag(card('Lunch'), at(UNASSIGNED, 12.5), at(ATLAS, 12.5))
    await settle()
    update({ events: [timed('Both', ['atlas', 'room: 2'])] })
    const [first] = within(column(ATLAS)).getAllByRole('button')
    if (!first) throw new Error('No card')
    drag(first, at(ATLAS, 9.5), at(UNASSIGNED, 9.5))
    expect(patches()).toEqual([{ details: { resourceIds: ['atlas'] } }, { details: { resourceIds: ['room: 2'] } }])
  })

  it('previews only in the column under the pointer, and changes nothing when put back', () => {
    const { onEventUpdate } = setup()
    hold(card('Review'), at(ATLAS, 9.5), at(BOREALIS, 9.5))
    expect(screen.getAllByTestId('drag-preview')).toHaveLength(1)
    expect(column(BOREALIS).contains(screen.getByTestId('drag-preview'))).toBe(true)
    fireEvent.pointerMove(window, { ...mouse, ...at(ATLAS, 9.5) })
    fireEvent.pointerUp(window, { ...mouse, ...at(ATLAS, 9.5) })
    expect(onEventUpdate).not.toHaveBeenCalled()
  })

  it('refuses a room that is taken, for moving and for creating', async () => {
    const { onEventUpdate } = setup({
      allowOverlap: false,
      events: [timed('Review', ['atlas']), timed('Interview', ['room: 2'], '09:30', '10:30')],
    })
    drag(card('Review'), at(ATLAS, 9.5), at(BOREALIS, 9.5))
    expect(screen.getByRole('list', { name: 'Problems' }).textContent).toContain('Review was not moved. Overlaps with Interview.')
    await settle()
    drag(column(BOREALIS), at(BOREALIS, 8), at(BOREALIS, 9.8))
    expect(screen.getByRole('list', { name: 'Problems' }).textContent).toContain('New event was not created. Overlaps with Interview.')
    expect(onEventUpdate).not.toHaveBeenCalled()
  })

  it('asks the host about the resource', () => {
    const canChange = vi.fn<NonNullable<EventCalendarProps['canChange']>>((_event, _span, ids) => !ids.includes('room: 2'))
    const { onEventUpdate } = setup({ canChange })
    drag(card('Review'), at(ATLAS, 9.5), at(BOREALIS, 9.5))
    expect(onEventUpdate).not.toHaveBeenCalled()
    expect(screen.getByRole('list', { name: 'Problems' }).textContent).toContain('Not allowed here.')
  })

  it('asks which occurrences of a series to reassign', async () => {
    const series: CalendarEvent = { ...timed('Review', ['atlas']), recurrence: { frequency: 'daily', interval: 1, end: { type: 'never' } } }
    const { onEventUpdate, user } = setup({ events: [series] })
    drag(card('Review'), at(ATLAS, 9.5), at(BOREALIS, 9.5))
    await settle()
    await user.click(screen.getByRole('button', { name: 'Save' }))
    const change = onEventUpdate.mock.calls[0]?.[0]
    expect(change?.scope).toBe('one')
    expect(change?.updated.resourceIds).toEqual(['atlas'])
    expect(Object.values(change?.updated.recurrence?.overrides ?? {})).toEqual([{ details: { resourceIds: ['room: 2'] } }])
  })
})
