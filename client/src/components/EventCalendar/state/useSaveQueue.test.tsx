import { act, renderHook } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import type { Operation } from '../core/operations'
import { timedSpan } from '../core/testEvents'
import type { CalendarEvent, EventChange, EventPatch } from '../EventCalendar.types'
import { useSaveQueue } from './useSaveQueue'

const saved: CalendarEvent[] = [
  { id: 'a', title: 'A', ...timedSpan('2026-01-15 09:00', '2026-01-15 10:00') },
  { id: 'b', title: 'B', ...timedSpan('2026-01-15 11:00', '2026-01-15 12:00') },
]
const update = (eventId: string, patch: EventPatch): Operation => ({
  type: 'update',
  title: eventId,
  newId: `new-${eventId}`,
  target: { eventId, occurrenceKey: null, scope: null },
  patch,
})

/** A host that keeps events, whose saves finish when the test says so. */
const setup = () => {
  const calls: { change: EventChange; finish: () => Promise<void>; fail: () => Promise<void> }[] = []
  const announce = vi.fn<(message: string) => void>()
  const hook = renderHook(
    () => {
      const [events, setEvents] = useState(saved)
      const onEventUpdate = (change: EventChange) =>
        new Promise<void>((resolve, reject) => {
          calls.push({
            change,
            finish: async () =>
              act(async () => {
                setEvents((current) => current.map((event) => (event.id === change.updated.id ? change.updated : event)))
                resolve()
              }),
            fail: async () => act(async () => reject(new Error('Offline'))),
          })
        })
      return { queue: useSaveQueue({ events, announce, onEventUpdate, onEventCreate: undefined, onEventDelete: undefined }), setEvents }
    },
    { wrapper: StrictMode },
  )
  const call = (index: number) => {
    const found = calls[index]
    if (!found) throw new Error(`Save ${index} was not sent`)
    return found
  }
  const titles = () => hook.result.current.queue.events.map(({ title, location }) => (location ? `${title} (${location})` : title))
  const add = (operation: Operation) => act(() => hook.result.current.queue.add(operation))
  return { ...hook, calls, call, titles, add, announce }
}

const rename = (id: string, title: string) => update(id, { details: { title } })
const relocate = (id: string, location: string) => update(id, { details: { location } })

it('shows a change at once, and marks it until it is saved', async () => {
  const { result, add, titles, call, announce } = setup()
  add(rename('a', 'A2'))
  expect(titles()).toEqual(['A2', 'B'])
  expect([...result.current.queue.pendingIds]).toContain('a')
  await call(0).finish()
  expect(titles()).toEqual(['A2', 'B'])
  expect(result.current.queue.pendingIds.size).toBe(0)
  expect(announce).toHaveBeenLastCalledWith('a saved')
})

describe('order', () => {
  it('sends changes to one event one after another, each built on the last', async () => {
    const { add, calls, call, titles } = setup()
    add(rename('a', 'A2'))
    add(relocate('a', 'Room'))
    expect(calls).toHaveLength(1)
    expect(titles()).toEqual(['A2 (Room)', 'B'])
    await call(0).finish()
    expect(calls).toHaveLength(2)
    expect(call(1).change.updated).toMatchObject({ title: 'A2', location: 'Room' })
    expect(call(1).change.patch).toEqual({ details: { location: 'Room' } })
  })

  it('does not hold up other events', () => {
    const { add, calls } = setup()
    add(rename('a', 'A2'))
    add(rename('b', 'B2'))
    expect(calls).toHaveLength(2)
  })
})

describe('failure', () => {
  it('undoes only the change that failed', async () => {
    const { add, call, titles, result } = setup()
    add(rename('a', 'A2'))
    add(relocate('a', 'Room'))
    add(rename('b', 'B2'))
    await call(0).fail()
    expect(titles()).toEqual(['A (Room)', 'B2'])
    expect(call(2).change.updated).toMatchObject({ title: 'A', location: 'Room' })
    expect(result.current.queue.failures).toHaveLength(1)
  })

  it('tries again on top of what was saved since', async () => {
    const { add, call, titles, result } = setup()
    add(rename('a', 'A2'))
    await call(0).fail()
    add(relocate('a', 'Room'))
    await call(1).finish()
    act(() => result.current.queue.retry(result.current.queue.failures[0]?.id ?? 0))
    expect(titles()).toEqual(['A2 (Room)', 'B'])
    expect(result.current.queue.failures).toEqual([])
    await call(2).finish()
    expect(titles()).toEqual(['A2 (Room)', 'B'])
  })

  it('reports a change to an event that was deleted meanwhile', async () => {
    const { add, call, calls, result } = setup()
    add(rename('a', 'A2'))
    add(relocate('a', 'Room'))
    act(() => result.current.setEvents([]))
    await call(0).fail()
    await act(async () => {})
    expect(calls).toHaveLength(1)
    expect(result.current.queue.failures.map(({ reason }) => reason)).toEqual(['rejected', 'gone'])
  })
})

it('still sends what is waiting after it is unmounted', async () => {
  const { add, call, calls, unmount } = setup()
  add(rename('a', 'A2'))
  add(relocate('a', 'Room'))
  unmount()
  await call(0).finish()
  expect(calls).toHaveLength(2)
  expect(call(1).change.updated).toMatchObject({ title: 'A2', location: 'Room' })
})
