import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { ana, button, card, lunch, plain, popover, renderHost, review } from '../testHost'

beforeEach(() => {
  // jsdom has no layout, so it does not scroll elements into view.
  HTMLElement.prototype.scrollIntoView = vi.fn<() => void>()
})

describe('details', () => {
  it('opens beside the event, shows everything about it, and closes again', async () => {
    const { user } = renderHost([{ ...review, attendees: [ana], description: 'Bring notes', timeZone: 'Asia/Tokyo' }])
    await user.click(card('Review'))
    const text = plain(popover()?.textContent)
    expect(text).toContain('Thursday, January 15, 2026, 9:00 – 10:00 AM')
    expect(text).toContain('In Asia/TokyoFriday, January 16, 2026, 12:00 – 1:00 AM')
    for (const part of ['Upstairs', 'Room 1', 'Ana Silva (accepted)', 'Bring notes']) expect(text).toContain(part)
    await user.click(card('Review'))
    expect(popover()).toBeNull()
    await user.keyboard('{Enter}')
    expect(popover()).not.toBeNull()
    await user.keyboard('{Escape}')
    expect(popover()).toBeNull()
    expect(document.activeElement).toBe(card('Review'))
  })

  it('has no actions that are not allowed', async () => {
    const { user } = renderHost([review], { readOnly: true })
    await user.click(card('Review'))
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull()
    expect(screen.queryByRole('button', { name: 'New event' })).toBeNull()
  })

  it('closes one layer at a time over the list of a day', async () => {
    const events = Array.from({ length: 6 }, (_, index) => ({ ...review, id: `r${index}`, title: `Review ${index}` }))
    const { user } = renderHost(events, { defaultView: 'month' })
    await user.click(button(/^3 more/))
    const list = screen.getByRole('dialog', { name: /^Events on/ })
    await user.click(within(list).getByRole('button', { name: /^Review 5/ }))
    expect(screen.getByRole('dialog', { name: 'Review 5' })).toBeTruthy()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Review 5' })).toBeNull()
    expect(list.isConnected).toBe(true)
    await user.keyboard('{Escape}')
    expect(list.isConnected).toBe(false)
  })

  it('closes when the event is deleted elsewhere', async () => {
    const { user, replaceEvents } = renderHost([review, lunch])
    await user.click(card('Review'))
    replaceEvents([lunch])
    expect(popover()).toBeNull()
    expect(screen.getByRole('status').textContent).toBe('The event was deleted')
  })

  it('opens through the ref handle, on the date of the event', () => {
    const { handle } = renderHost([review], { defaultDate: '2026-06-01' })
    handle((calendar) => calendar.openEvent('review'))
    expect(screen.getByRole('grid', { name: /Jan 11/ })).toBeTruthy()
    expect(popover()).not.toBeNull()
  })

  it('lets the host replace its content', async () => {
    const { user } = renderHost([review], { renderEventDetails: ({ event }) => <b>Custom {event.id}</b> })
    await user.click(card('Review'))
    expect(popover()?.textContent).toContain('Custom review')
    expect(popover()?.textContent).not.toContain('Upstairs')
  })
})
