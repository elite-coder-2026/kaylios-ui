import { screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NEVER, timedSpan } from '../../core/testEvents'
import { ana, button, card, edit, editor, field, renderHost, replaceText, review } from '../testHost'

beforeEach(() => {
  // jsdom has no layout, so it does not scroll elements into view.
  HTMLElement.prototype.scrollIntoView = vi.fn<() => void>()
})

describe('editor', () => {
  it('saves only what changed, and returns focus to the event', async () => {
    const { user, calls } = renderHost([review])
    await edit(user, 'Review')
    await replaceText(user, 'Title', 'Planning')
    await user.click(button('Save'))
    expect(calls.update.mock.calls[0]?.[0]).toMatchObject({ patch: { details: { title: 'Planning' } }, updated: { ...review, title: 'Planning' } })
    expect(editor()).toBeNull()
    expect(document.activeElement).toBe(card('Planning'))
  })

  it('moves the end with the start', async () => {
    const { user, calls } = renderHost([review])
    await edit(user, 'Review')
    await replaceText(user, 'Start time', '14:30')
    expect(field('End time').value).toBe('3:30 PM')
    await user.click(button('Save'))
    expect(calls.update.mock.calls[0]?.[0].patch).toEqual({ span: timedSpan('2026-01-15 14:30', '2026-01-15 15:30') })
  })

  it('shows problems beside their fields, and focuses the first', async () => {
    const { user, calls } = renderHost([review])
    await edit(user, 'Review')
    await replaceText(user, 'End time', '8:00')
    await user.clear(screen.getByLabelText('Title'))
    await user.click(button('Save'))
    const title = screen.getByLabelText('Title')
    expect(document.activeElement).toBe(title)
    expect(document.getElementById(title.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Enter a title.')
    expect(screen.getByText('The end must be after the start.')).toBeTruthy()
    await user.type(title, 'Fixed')
    expect(screen.queryByText('Enter a title.')).toBeNull()
    await user.click(button('Save'))
    expect(document.activeElement).toBe(field('End time'))
    expect(calls.update).not.toHaveBeenCalled()
  })

  it('does not save a time that cannot be read', async () => {
    const { user, calls } = renderHost([review])
    await edit(user, 'Review')
    await replaceText(user, 'Start time', 'soon')
    await user.click(button('Save'))
    expect(document.activeElement).toBe(field('Start time'))
    expect(calls.update).not.toHaveBeenCalled()
  })

  it('asks before discarding changes, but not when there are none', async () => {
    const { user, calls } = renderHost([review])
    await edit(user, 'Review')
    await user.keyboard('{Escape}')
    expect(editor()).toBeNull()
    await edit(user, 'Review')
    await replaceText(user, 'Location', 'Downstairs')
    await user.keyboard('{Escape}')
    const question = screen.getByRole('alertdialog', { name: 'Discard changes?' })
    await user.click(within(question).getByRole('button', { name: 'Keep editing' }))
    expect(field('Location').value).toBe('Downstairs')
    await user.click(button('Cancel'))
    await user.click(button('Discard'))
    expect(editor()).toBeNull()
    expect(calls.update).not.toHaveBeenCalled()
  })

  it('creates an event with every kind of field', async () => {
    const { user, calls } = renderHost([{ ...review, attendees: [ana] }], {
      renderEditorFields: ({ onMetaChange }) => (
        <button type="button" onClick={() => onMetaChange({ code: 7 })}>
          Set code
        </button>
      ),
    })
    await user.click(button('New event'))
    await user.type(screen.getByLabelText('Title'), 'Workshop')
    await user.click(screen.getByRole('checkbox', { name: 'All day' }))
    await user.click(screen.getByRole('combobox', { name: /^Repeat/ }))
    await user.click(screen.getByRole('option', { name: 'Weekly' }))
    await user.click(screen.getByRole('checkbox', { name: 'Friday' }))
    await user.type(screen.getByLabelText('Location'), 'Hall')
    await user.click(screen.getByRole('checkbox', { name: 'Room 2' }))
    await user.type(screen.getByLabelText('Add a name or email'), 'ana silva{Enter}ben@example.com')
    await user.click(screen.getByRole('radio', { name: 'Red' }))
    await user.type(screen.getByLabelText('Description'), 'All of it')
    await user.click(button('Set code'))
    await user.click(button('Save'))
    expect(calls.create).toHaveBeenCalledWith({
      title: 'Workshop',
      kind: 'allDay',
      startDate: '2026-01-15',
      endDate: '2026-01-16',
      recurrence: { frequency: 'weekly', weekdays: [4, 5], interval: 1, end: NEVER },
      location: 'Hall',
      resourceIds: ['r2'],
      attendees: [{ ...ana, status: 'pending' }, { id: 'ben@example.com', name: 'ben@example.com', email: 'ben@example.com', status: 'pending' }],
      color: '#dc2626',
      description: 'All of it',
      meta: { code: 7 },
    })
  })

  it('keeps what was typed when the event is deleted elsewhere, but cannot save it', async () => {
    const { user, replaceEvents } = renderHost([review])
    await edit(user, 'Review')
    await replaceText(user, 'Title', 'Planning')
    replaceEvents([])
    expect(field('Title').value).toBe('Planning')
    expect(document.activeElement?.textContent).toMatch(/was deleted/)
    expect(button('Save').hasAttribute('disabled')).toBe(true)
  })

  it('opens through the ref handle, empty or for an event', async () => {
    const { user, handle } = renderHost([review])
    handle((calendar) => calendar.openEditor(timedSpan('2026-01-16 07:00', '2026-01-16 07:45')))
    expect(field('End time').value).toBe('7:45 AM')
    await user.click(button('Cancel'))
    handle((calendar) => calendar.openEditor({ eventId: 'review' }))
    expect(field('Title').value).toBe('Review')
  })
})
