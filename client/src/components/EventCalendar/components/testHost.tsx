import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, useState } from 'react'
import { vi } from 'vitest'
import { CHICAGO, NEVER, timedSpan } from '../core/testEvents'
import { EventCalendar } from '../EventCalendar'
import type {
  Attendee,
  CalendarEvent,
  EventCalendarHandle,
  EventCalendarProps,
  EventChange,
  EventDeletion,
  EventDraft,
  Resource,
} from '../EventCalendar.types'


export const ana: Attendee = { id: 'ana', name: 'Ana Silva', status: 'accepted' }
export const rooms: Resource[] = [
  { id: 'r1', name: 'Room 1' },
  { id: 'r2', name: 'Room 2' },
]
export const review = {
  id: 'review',
  title: 'Review',
  location: 'Upstairs',
  resourceIds: ['r1'],
  ...timedSpan('2026-01-15 09:00', '2026-01-15 10:00'),
} satisfies CalendarEvent
export const lunch: CalendarEvent = { id: 'lunch', title: 'Lunch', resourceIds: ['r1'], ...timedSpan('2026-01-15 12:00', '2026-01-15 13:00') }
export const standup: CalendarEvent = {
  id: 'standup',
  title: 'Standup',
  ...timedSpan('2026-01-12 08:00', '2026-01-12 08:30'),
  recurrence: { frequency: 'daily', interval: 1, end: NEVER },
}

/** A host that keeps its events. Saves wait while `gate` is closed, and fail when it says so. */
export const renderHost = (initial: CalendarEvent[], props: Partial<EventCalendarProps> = {}) => {
  const ref = createRef<EventCalendarHandle>()
  const saved = { current: initial }
  const gate = { shouldFail: false, wait: Promise.resolve() }
  const setEvents = { current: (() => {}) as (events: CalendarEvent[]) => void }
  const calls = {
    create: vi.fn<(draft: EventDraft) => void>(),
    update: vi.fn<(change: EventChange) => void>(),
    remove: vi.fn<(deletion: EventDeletion) => void>(),
  }
  const Host = () => {
    const [events, set] = useState(initial)
    const store = (next: CalendarEvent[]) => {
      saved.current = next
      set(next)
    }
    setEvents.current = store
    const save = async (apply: (events: CalendarEvent[]) => CalendarEvent[]) => {
      await gate.wait
      if (gate.shouldFail) throw new Error('Offline')
      store(apply(saved.current))
    }
    const withNew = (events: CalendarEvent[], draft: EventDraft | null) => (draft ? [...events, { ...draft, id: `id-${events.length}` }] : events)
    return (
      <EventCalendar
        ref={ref}
        events={events}
        resources={rooms}
        timeZone={CHICAGO}
        locale="en-US"
        defaultView="week"
        defaultDate="2026-01-15"
        onEventCreate={async (draft) => {
          calls.create(draft)
          await save((current) => withNew(current, draft))
        }}
        onEventUpdate={async (change) => {
          calls.update(change)
          await save((current) => withNew(current.map((event) => (event.id === change.event.id ? change.updated : event)), change.created))
        }}
        onEventDelete={async (deletion) => {
          calls.remove(deletion)
          await save((current) => current.flatMap((event) => (event.id === deletion.event.id ? (deletion.updated ?? []) : event)))
        }}
        {...props}
      />
    )
  }
  const { unmount } = render(<Host />)
  const handle = (action: (handle: EventCalendarHandle) => void) =>
    act(() => {
      if (ref.current) action(ref.current)
    })
  return { user: userEvent.setup(), calls, gate, saved, handle, unmount, replaceEvents: (events: CalendarEvent[]) => act(() => setEvents.current(events)) }
}

/** A promise that the test finishes. */
export const pause = () => {
  let resolve = () => {}
  const promise = new Promise<void>((done) => {
    resolve = done
  })
  return { promise, resolve: () => resolve() }
}
/** The list that opens below a time field has the same name as the field. */
export const field = (label: string) => {
  const found = screen.getAllByLabelText(label).find((element) => element instanceof HTMLInputElement)
  if (!found) throw new Error(`No field ${label}`)
  return found
}

export const cards = (title: string) => screen.queryAllByRole('button', { name: new RegExp(`^${title}, `) })
export const card = (title: string) => {
  const [first] = cards(title)
  if (!first) throw new Error(`No card ${title}`)
  return first
}
export const button = (name: string | RegExp) => screen.getByRole('button', { name })
export const popover = () => screen.queryByRole('dialog', { name: 'Review' })
export const editor = () => screen.queryByRole('dialog', { name: /^(Edit|New) event$/ })
export const replaceText = async (user: ReturnType<typeof userEvent.setup>, label: string, text: string) => {
  await user.clear(field(label))
  await user.type(field(label), `${text}{Tab}`)
}
export const plain = (text: string | null | undefined) => (text ?? '').replaceAll(/\s/g, ' ')
/** Opens the editor for the first card with this title. */
export const edit = async (user: ReturnType<typeof userEvent.setup>, title: string) => {
  await user.click(card(title))
  await user.click(button('Edit'))
}

