import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import type { UserEvent } from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { constrained, link, manual, workTask } from '../../engine/testTasks.ts'
import type { GanttTask } from '../../engine/types.ts'
import { barOf, button, cellOf, plain, plan, renderChart, rowOf, status, textOf } from '../testHost'

const DAY = 480
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
})

const dialog = () => within(screen.getByRole('dialog', { name: /^Edit / }))
const field = (name: string) => dialog().getByRole<HTMLInputElement>('textbox', { name })
const type = async (user: UserEvent, name: string, text: string) => {
  await user.clear(field(name))
  if (text !== '') await user.type(field(name), text)
}
const choose = async (user: UserEvent, label: string, option: string) => {
  await user.click(dialog().getByRole('combobox', { name: new RegExp(`^${label}`) }))
  await user.click(dialog().getByRole('option', { name: option }))
}
const save = (user: UserEvent) => user.click(dialog().getByRole('button', { name: 'Save' }))
const open = async (user: UserEvent, name: string) => {
  await user.click(cellOf(name, 'name'))
  await user.click(button('Edit'))
}
const taskIn = (tasks: readonly GanttTask[], id: string) => tasks.find((task) => task.id === id)

describe('opening', () => {
  it('works from the toolbar, the task list and the bars, and gives the focus back', async () => {
    const { user } = renderChart()
    expect(button('Edit').getAttribute('aria-disabled')).toBe('true')
    await user.click(cellOf('Survey', 'name'))
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(field('Name').value).toBe('Survey')
    expect(document.activeElement).toBe(field('Name'))
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(document.activeElement).toBe(cellOf('Survey', 'name')))

    act(() => barOf('Clear').focus())
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(field('Name').value).toBe('Clear')
    await user.keyboard('{Escape}')
    await waitFor(() => expect(document.activeElement).toBe(barOf('Clear')))

    fireEvent.doubleClick(barOf('Party'))
    expect(field('Name').value).toBe('Party')
    await user.click(dialog().getByRole('button', { name: 'Cancel' }))
    const number = rowOf('Walls').querySelector('[role="rowheader"], [role="gridcell"]')
    if (number) fireEvent.doubleClick(number)
    expect(field('Name').value).toBe('Walls')
  })

  it('needs one task that may be changed', async () => {
    const { user, rerender } = renderChart({}, { tasks: [workTask('A', DAY, { readOnly: true }), workTask('B', DAY)], dependencies: [] })
    await user.click(cellOf('A', 'name'))
    await user.click(button('Edit'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(status()).toBe('“A” is read-only.')
    await user.keyboard('{Control>}')
    await user.click(cellOf('B', 'name'))
    await user.keyboard('{/Control}')
    expect(button('Edit').getAttribute('aria-disabled')).toBe('true')
    rerender({ readOnly: true })
    act(() => cellOf('B', 'name').focus())
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})

describe('saving', () => {
  it('changes everything in one step', async () => {
    const { user, current, onChange } = renderChart()
    await open(user, 'Party')
    await type(user, 'Name', 'Big party')
    await type(user, 'Duration', '1d 4h')
    await type(user, 'Progress in percent', '25')
    await type(user, 'Predecessors', '2SS+1d')
    await type(user, 'Assignees', 'ana, Ben')
    await save(user)
    expect(screen.queryByRole('dialog')).toBeNull()
    await waitFor(() => expect(onChange).toHaveBeenCalledTimes(1))
    expect(taskIn(current.data.tasks, 'Party')).toMatchObject({
      name: 'Big party',
      durationMinutes: 720,
      progress: 25,
      assignees: [{ id: 'ana', name: 'Ana' }, { id: 'Ben', name: 'Ben' }],
    })
    expect(current.data.dependencies.at(-1)).toMatchObject({ fromId: 'Survey', toId: 'Party', type: 'SS', lagMinutes: DAY })
    await user.click(button('Undo'))
    await waitFor(() => expect(current.data.tasks).toEqual(plan.tasks))
    expect(current.data.dependencies).toEqual(plan.dependencies)
  })

  it('saves nothing when nothing changed', async () => {
    const { user, onChange } = renderChart()
    await open(user, 'Survey')
    await save(user)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('keeps what someone else changed in the meantime', async () => {
    const { user, current, receive } = renderChart()
    await open(user, 'Party')
    await type(user, 'Name', 'Mine')
    receive({ ...plan, tasks: plan.tasks.map((task) => (task.id === 'Party' ? workTask('Party', 3 * DAY) : task)) })
    await save(user)
    await waitFor(() => expect(taskIn(current.data.tasks, 'Party')).toMatchObject({ name: 'Mine', durationMinutes: 3 * DAY }))
  })

  it('says what is wrong at each field, and goes to the first', async () => {
    const { user, onChange } = renderChart()
    await open(user, 'Party')
    await type(user, 'Name', ' ')
    await type(user, 'Duration', 'soon')
    await type(user, 'Predecessors', '99')
    await save(user)
    expect(dialog().getByText('A task needs a name.')).toBeDefined()
    expect(dialog().getByText(/Use days, hours or minutes/)).toBeDefined()
    expect(dialog().getByText('There is no row 99.')).toBeDefined()
    expect(document.activeElement).toBe(field('Name'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('stays open with the reason when the change is refused', async () => {
    const { user } = renderChart({ canChange: () => 'The plan is final.' })
    await open(user, 'Party')
    await type(user, 'Name', 'Other')
    await save(user)
    expect(dialog().getByRole('alert').textContent).toBe('The plan is final.')
    expect(field('Name').value).toBe('Other')
  })

  it('refuses a circle', async () => {
    const { user } = renderChart()
    await open(user, 'Survey')
    await type(user, 'Predecessors', '3')
    await save(user)
    expect(dialog().getByRole('alert').textContent).toMatch(/would make a circle/)
  })
})

describe('the schedule', () => {
  it.each([
    ['Start no earlier than', 'startNoEarlierThan'],
    ['Finish no later than', 'finishNoLaterThan'],
    ['Must start on', 'mustStartOn'],
  ])('can be “%s” a date', async (label, constraint) => {
    const { user, current } = renderChart()
    await open(user, 'Party')
    await choose(user, 'Schedule', label)
    // It begins with the present dates of the task.
    expect(field('Date').value).toBe('03/02/2026')
    await type(user, 'Date', '3/12/2026')
    await type(user, 'Time', '9:00 AM')
    await save(user)
    await waitFor(() =>
      expect(taskIn(current.data.tasks, 'Party')).toMatchObject({
        scheduling: { mode: 'auto', constraint: { type: constraint, date: '2026-03-12T09:00:00.000Z' } },
      }),
    )
  })

  it('can be a manual date, and go back to as early as possible', async () => {
    const { user, current } = renderChart()
    await open(user, 'Clear')
    await choose(user, 'Schedule', 'Manual: keep my date')
    await type(user, 'Date', '3/2/2026')
    await save(user)
    expect(textOf('Clear', 'start')).toBe('Mar 2, 2026, 9:00 AM')
    await open(user, 'Clear')
    expect(dialog().getByText(/Its date is fixed, but it depends on “Survey”/)).toBeDefined()
    await choose(user, 'Schedule', 'As early as possible')
    expect(dialog().queryByRole('textbox', { name: 'Date' })).toBeNull()
    await save(user)
    await waitFor(() => expect(taskIn(current.data.tasks, 'Clear')).toMatchObject({ scheduling: { mode: 'auto' } }))
    expect(textOf('Clear', 'start')).toBe('Mar 3, 2026, 9:00 AM')
  })

  it('shows the rule that a task has, and asks for a date that can be read', async () => {
    const { user } = renderChart({}, {
      tasks: [workTask('A', DAY, constrained('finishNoLaterThan', '2026-03-20T17:00:00Z')), workTask('B', DAY, manual('2026-03-05T09:00:00Z'))],
      dependencies: [],
    })
    await open(user, 'A')
    expect(field('Date').value).toBe('03/20/2026')
    await type(user, 'Date', 'someday')
    await save(user)
    expect(document.activeElement).toBe(field('Date'))
    await user.keyboard('{Escape}')
    await open(user, 'B')
    expect(field('Date').value).toBe('03/05/2026')
  })
})

describe('the kind', () => {
  it('turns a task into a milestone, which has other fields', async () => {
    const { user, current } = renderChart()
    await open(user, 'Party')
    await choose(user, 'Kind', 'Milestone')
    expect(dialog().queryByRole('textbox', { name: 'Duration' })).toBeNull()
    await choose(user, 'Progress', 'Complete')
    await save(user)
    await waitFor(() => expect(taskIn(current.data.tasks, 'Party')).toMatchObject({ kind: 'milestone', complete: true }))
  })

  it('stays a summary while there are tasks in it', async () => {
    const { user } = renderChart()
    await open(user, 'Site')
    expect(dialog().queryByRole('combobox')).toBeNull()
    expect(dialog().getAllByRole('textbox')).toEqual([field('Name')])
  })

  it('explains why a task with dependencies cannot become a summary', async () => {
    const { user } = renderChart()
    await open(user, 'Survey')
    await choose(user, 'Kind', 'Summary')
    await save(user)
    expect(dialog().getByRole('alert').textContent).toMatch(/Summaries cannot have dependencies/)
  })
})

it('has fields of the application, which are saved with the rest', async () => {
  const { user, current, onChange } = renderChart({
    renderEditorFields: ({ task, meta, onMetaChange }) => (
      <label>
        Note for {task.name}
        <input value={String(meta ?? '')} onChange={(event) => onMetaChange(event.target.value)} />
      </label>
    ),
  })
  await open(user, 'Party')
  await user.type(field('Note for Party'), 'Cake')
  expect(onChange).not.toHaveBeenCalled()
  await type(user, 'Name', 'Fun')
  await save(user)
  await waitFor(() => expect(taskIn(current.data.tasks, 'Party')).toMatchObject({ name: 'Fun', meta: 'Cake' }))
  expect(onChange).toHaveBeenCalledTimes(1)
})

it('closes when the task is deleted or locked elsewhere', async () => {
  const { user, receive } = renderChart()
  await open(user, 'Party')
  receive({ ...plan, tasks: plan.tasks.filter(({ id }) => id !== 'Party') })
  expect(screen.queryByRole('dialog')).toBeNull()
  receive(plan)
  expect(screen.queryByRole('dialog')).toBeNull()
  await open(user, 'Survey')
  receive({ ...plan, tasks: plan.tasks.map((task) => (task.id === 'Survey' ? { ...task, readOnly: true } : task)) })
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('leaves the undo shortcut to the dialog, and works without dates', async () => {
  const { user, current } = renderChart({}, { ...plan, dependencies: [link('Survey', 'Clear'), link('Clear', 'Survey')] })
  await open(user, 'Party')
  await type(user, 'Name', 'First')
  await save(user)
  await waitFor(() => expect(taskIn(current.data.tasks, 'Party')).toMatchObject({ name: 'First' }))
  await open(user, 'Party')
  act(() => dialog().getByRole('button', { name: 'Cancel' }).focus())
  await user.keyboard('{Control>}z{/Control}')
  expect(plain(textOf('Party', 'name'))).toBe('First')
})
