import { act, screen, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { instant, starts, timedSpan } from '../../core/testEvents'
import { ana, button, card, cards, edit, editor, lunch, pause, plain, renderHost, replaceText, review, standup } from '../testHost'

beforeEach(() => {
  // jsdom has no layout, so it does not scroll elements into view.
  HTMLElement.prototype.scrollIntoView = vi.fn<() => void>()
})

describe('repeating events', () => {
  const scopeOf = async (user: ReturnType<typeof userEvent.setup>, name: string, confirm: string) => {
    const dialog = screen.getByRole('dialog', { name: /repeating event$/ })
    await user.click(within(dialog).getByRole('radio', { name }))
    await user.click(within(dialog).getByRole('button', { name: confirm }))
  }
  const titles = () => cards('Standup').length + cards('Sync').length

  it.each([
    ['This event', 5, 1],
    ['This and following events', 2, 4],
    ['All events', 0, 6],
  ])('edits %s', async (scope, before, after) => {
    const { user, calls } = renderHost([standup])
    // January 12 to 17 are on screen, and the third card is January 14.
    const third = cards('Standup')[2]
    if (!third) throw new Error('No third card')
    await user.click(third)
    await user.click(button('Edit'))
    await replaceText(user, 'Title', 'Sync')
    await user.click(button('Save'))
    expect(calls.update).not.toHaveBeenCalled()
    await scopeOf(user, scope, 'Save')
    expect(editor()).toBeNull()
    expect([cards('Standup').length, cards('Sync').length]).toEqual([before, after])
    expect(calls.update.mock.calls[0]?.[0].occurrenceKey).toBe(instant('2026-01-14 08:00'))
    expect(titles()).toBe(6)
  })

  it.each([
    ['This event', ['2026-01-12 08:00', '2026-01-13 08:00', '2026-01-15 08:00']],
    ['This and following events', ['2026-01-12 08:00', '2026-01-13 08:00']],
    ['All events', []],
  ])('deletes %s', async (scope, left) => {
    const { user, saved } = renderHost([standup])
    const third = cards('Standup')[2]
    if (!third) throw new Error('No third card')
    await user.click(third)
    await user.click(button('Delete'))
    await scopeOf(user, scope, 'Delete')
    expect(saved.current.flatMap((event) => starts(event, '2026-01-12', '2026-01-16'))).toEqual(left)
  })

  it('does not offer this event for a new rule', async () => {
    const { user, calls } = renderHost([standup])
    await edit(user, 'Standup')
    await replaceText(user, 'Every … days', '2')
    await user.click(button('Save'))
    expect(screen.queryByRole('radio', { name: 'This event' })).toBeNull()
    await scopeOf(user, 'All events', 'Save')
    expect(calls.update.mock.calls[0]?.[0].updated.recurrence?.interval).toBe(2)
  })
})

describe('saving', () => {
  it('confirms a deletion, and undoes it when it fails', async () => {
    const { user, gate } = renderHost([review])
    gate.shouldFail = true
    await user.click(card('Review'))
    await user.click(button('Delete'))
    expect(document.activeElement).toBe(button('Keep'))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    expect(cards('Review')).toHaveLength(1)
    expect(screen.getByText('“Review” could not be deleted. The change was undone.')).toBeTruthy()
    gate.shouldFail = false
    await user.click(button('Try again'))
    expect(cards('Review')).toHaveLength(0)
    expect(screen.queryByRole('list', { name: 'Problems' })).toBeNull()
  })

  it('shows a change at once and marks it as pending', async () => {
    const { user, gate, unmount } = renderHost([review])
    const { promise, resolve } = pause()
    gate.wait = promise
    await edit(user, 'Review')
    await replaceText(user, 'Title', 'Planning')
    await user.click(button('Save'))
    expect(card('Planning').getAttribute('aria-label')).toMatch(/, saving$/)
    await act(async () => resolve())
    expect(card('Planning').getAttribute('aria-label')).not.toMatch(/saving/)
    unmount()
  })

  it('does not let a new event be changed before it is saved', async () => {
    const { user, gate } = renderHost([])
    const { promise, resolve } = pause()
    gate.wait = promise
    await user.click(button('New event'))
    await user.type(screen.getByLabelText('Title'), 'Review')
    await user.click(button('Save'))
    await user.click(card('Review'))
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull()
    await user.keyboard('{Escape}')
    await act(async () => resolve())
    await user.click(card('Review'))
    expect(button('Edit')).toBeTruthy()
  })
})

describe('conflicts', () => {
  it('are listed in the editor and the details', async () => {
    const { user, calls } = renderHost([review, lunch])
    await edit(user, 'Review')
    expect(screen.queryByRole('region', { name: 'Conflicts' })).toBeNull()
    await replaceText(user, 'Start time', '12:30')
    expect(plain(screen.getByRole('region', { name: 'Conflicts' }).textContent)).toContain(
      'Lunch, Thursday, January 15, 2026, 12:00 – 1:00 PM (Room 1)',
    )
    await user.click(button('Save'))
    expect(calls.update).toHaveBeenCalledOnce()
    await user.click(card('Review'))
    expect(screen.getByRole('region', { name: 'Conflicts' })).toBeTruthy()
  })

  it('block the save when overlaps are not allowed, and say what is in the way', async () => {
    const { user, calls } = renderHost([review, lunch], { allowOverlap: false })
    await edit(user, 'Review')
    await replaceText(user, 'Start time', '12:30')
    await user.click(button('Save'))
    expect(calls.update).not.toHaveBeenCalled()
    expect(document.activeElement?.textContent).toMatch(/^Overlaps with Lunch/)
    await user.click(screen.getByRole('checkbox', { name: 'Room 1' }))
    await user.click(button('Save'))
    expect(calls.update).toHaveBeenCalledOnce()
  })

  it('block a move with the keyboard, and stay on screen until dismissed', async () => {
    const { user, calls } = renderHost([{ ...review, ...timedSpan('2026-01-15 11:00', '2026-01-15 12:00') }, lunch], { allowOverlap: false })
    card('Review').focus()
    await user.keyboard('m{ArrowDown}{Enter}')
    expect(calls.update).not.toHaveBeenCalled()
    expect(screen.getByRole('list', { name: 'Problems' }).textContent).toContain('Overlaps with Lunch.')
    await user.click(button('Dismiss'))
    expect(screen.queryByRole('list', { name: 'Problems' })).toBeNull()
  })

  it('still allow other changes to an event that already overlaps', async () => {
    const { user, calls } = renderHost([{ ...review, ...timedSpan('2026-01-15 12:00', '2026-01-15 12:30') }, lunch], { allowOverlap: false })
    await edit(user, 'Review')
    await replaceText(user, 'Title', 'Review 2')
    await user.click(button('Save'))
    expect(calls.update).toHaveBeenCalledOnce()
  })

  it('refuse a whole series that would overlap later on', async () => {
    const later = { ...lunch, resourceIds: undefined, attendees: [ana], ...timedSpan('2026-03-02 08:00', '2026-03-02 09:00') }
    const { user, calls } = renderHost([{ ...standup, attendees: undefined }, later], { allowOverlap: false })
    await edit(user, 'Standup')
    await user.type(screen.getByLabelText('Add a name or email'), 'Ana Silva')
    await user.click(button('Save'))
    await user.click(screen.getByRole('radio', { name: 'All events' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Change repeating event' })).getByRole('button', { name: 'Save' }))
    expect(calls.update).not.toHaveBeenCalled()
    expect(plain(editor()?.textContent)).toMatch(/Overlaps with Lunch, Monday, March 2, 2026/)
  })

  it('do not count someone who declined, so the save goes through', async () => {
    const attendees = [{ id: 'ana', name: 'Ana Silva', status: 'declined' as const }]
    const events = [
      { ...review, resourceIds: [], attendees: [{ id: 'ana', name: 'Ana Silva', status: 'accepted' as const }] },
      { ...lunch, resourceIds: [], attendees },
    ]
    const { user, calls } = renderHost(events, { allowOverlap: false })
    await edit(user, 'Review')
    await replaceText(user, 'Start time', '12:30')
    expect(screen.queryByRole('region', { name: 'Conflicts' })).toBeNull()
    await user.click(button('Save'))
    expect(calls.update).toHaveBeenCalledOnce()
  })
})
