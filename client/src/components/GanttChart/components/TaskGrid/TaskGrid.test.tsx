import { act, fireEvent, screen, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { link, manual, workTask } from '../../engine/testTasks.ts'
import { ganttColumns } from '../../index'
import { button, cellOf, focusedCell, grid, outline, plan, renderChart, rowOf, scroller, status, textOf } from '../testHost'

const DAY = 480
const ALL = 'Site .Survey .Clear Build .Walls .Done Party'

beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
})

const names = (ids: string[]) => ids.join(' ')
const selection = () =>
  within(grid())
    .getAllByRole('row', { selected: true })
    .map((row) => row.dataset.task)
    .join(' ')
const errorText = () => {
  const input = within(grid()).getByRole('textbox')
  expect(input.getAttribute('aria-invalid')).toBe('true')
  return document.getElementById(input.getAttribute('aria-describedby') ?? '')?.textContent
}
type User = ReturnType<typeof renderChart>['user']
const edit = async (user: User, name: string, column: string, text: string) => {
  await user.dblClick(cellOf(name, column))
  const input = within(grid()).getByRole('textbox')
  await user.clear(input)
  await user.type(input, `${text}{Enter}`)
}

describe('what it shows', () => {
  it('has a tree with dates from the schedule', () => {
    renderChart()
    expect(outline()).toBe(ALL)
    expect(within(grid()).getAllByRole('columnheader').map(({ textContent }) => textContent)).toEqual([
      '#', 'Task', 'Start', 'End', 'Duration', 'Progress', 'Predecessors', 'Assignees',
    ])
    expect(textOf('Clear', 'start')).toBe('Mar 3, 2026, 9:00 AM')
    expect(textOf('Clear', 'end')).toBe('Mar 4, 2026, 5:00 PM')
    expect(textOf('Site', 'duration')).toBe('3d')
    expect(textOf('Site', 'progress')).toBe('17%')
    expect(textOf('Walls', 'predecessors')).toBe('3FS')
    expect(textOf('Survey', 'assignees')).toBe('Ana')
    expect(textOf('Done', 'progress')).toBe('Not complete')
  })

  it('describes the tree to assistive technology', () => {
    renderChart()
    const attributes = (name: string) =>
      ['aria-level', 'aria-posinset', 'aria-setsize', 'aria-expanded', 'aria-rowindex'].map((key) => rowOf(name).getAttribute(key))
    expect(attributes('Site')).toEqual(['1', '1', '3', 'true', '2'])
    expect(attributes('Clear')).toEqual(['2', '2', '2', null, '4'])
    expect(grid().getAttribute('aria-rowcount')).toBe('8')
    expect(grid().querySelectorAll('[tabindex="0"]')).toHaveLength(1)
    expect(cellOf('Site', 'start').getAttribute('aria-readonly')).toBe('true')
    expect(cellOf('Clear', 'start').getAttribute('aria-readonly')).toBe('false')
  })

  it('marks conflicts with a sign and words', () => {
    renderChart({}, { ...plan, tasks: [...plan.tasks, workTask('Early', DAY, manual('2026-03-07T09:00:00Z'))], dependencies: [] })
    expect(within(cellOf('Early', 'name')).getByText(/^Conflict: Its date is not working time/)).toBeDefined()
  })

  it('takes columns of its own', () => {
    renderChart({
      columns: [
        { ...ganttColumns.name, width: 300 },
        { id: 'cost', header: 'Cost', renderCell: ({ task, rowNumber }) => `${rowNumber}: ${task.name.length} euros` },
        { ...ganttColumns.duration, header: 'Time', renderCell: ({ text }) => <b>{text}!</b> },
      ],
    })
    expect(textOf('Clear', 'cost')).toBe('3: 5 euros')
    expect(textOf('Clear', 'duration')).toBe('2d!')
    expect(cellOf('Clear', 'name').style.width).toBe('300px')
    expect(cellOf('Clear', 'cost').getAttribute('aria-readonly')).toBe('true')
  })

  it('renders only the rows near the visible part', () => {
    const tasks = Array.from({ length: 5000 }, (_, index) => workTask(`T${index}`, DAY))
    renderChart({}, { tasks, dependencies: [] })
    const count = () => grid().querySelectorAll('[data-task]').length
    expect(count()).toBeLessThan(40)
    scroller().scrollTop = 36 * 2500
    fireEvent.scroll(scroller())
    expect(rowOf('T2500')).toBeDefined()
    expect(count()).toBeLessThan(50)
    // The row that Tab leads to is always there.
    expect(rowOf('T0')).toBeDefined()
  })
})

describe('keyboard', () => {
  it('has one tab stop and moves between cells', async () => {
    const { user } = renderChart()
    act(() => cellOf('Site', 'name').focus())
    await user.keyboard('{ArrowDown}{ArrowRight}')
    expect(focusedCell()).toBe('Survey/start')
    await user.keyboard('{End}')
    expect(focusedCell()).toBe('Survey/assignees')
    await user.keyboard('{Control>}{End}{/Control}{Home}')
    expect(focusedCell()).toBe('Party/name')
    await user.keyboard('{PageUp}')
    expect(focusedCell()).toBe('Site/name')
    await user.keyboard('{ArrowUp}{ArrowRight}')
    expect(focusedCell()).toBe('header/start')
    await user.keyboard('{ArrowDown}{ArrowLeft}')
    expect(focusedCell()).toBe('Site/name')
    expect(grid().querySelectorAll('[tabindex="0"]')).toHaveLength(1)
  })

  it('moves by pages, and to the first row', async () => {
    const { user } = renderChart({}, { tasks: Array.from({ length: 300 }, (_, index) => workTask(`T${index}`, DAY)), dependencies: [] })
    await user.click(cellOf('T0', 'start'))
    await user.keyboard('{PageDown}{PageDown}')
    expect(focusedCell()).toBe('T20/start')
    await user.keyboard('{PageUp}')
    expect(focusedCell()).toBe('T10/start')
    // The last row is far outside the rendered part.
    await user.keyboard('{Control>}{End}{/Control}{PageDown}{ArrowDown}')
    expect(focusedCell()).toBe('T299/start')
    await user.keyboard('{Control>}{Home}{/Control}{PageUp}')
    expect(focusedCell()).toBe('T0/start')
  })

  it('moves between the column headers', async () => {
    const { user } = renderChart()
    act(() => cellOf('Site', 'name').focus())
    await user.keyboard('{ArrowUp}{End}')
    expect(focusedCell()).toBe('header/assignees')
    await user.keyboard('{ArrowRight}{ArrowLeft}')
    expect(focusedCell()).toBe('header/predecessors')
    await user.keyboard('{Home}{ArrowLeft}')
    expect(focusedCell()).toBe('header/name')
  })

  it('opens and closes summaries, and goes up to the parent', async () => {
    const { user } = renderChart()
    act(() => cellOf('Site', 'name').focus())
    await user.keyboard('{ArrowDown}{ArrowLeft}')
    expect(focusedCell()).toBe('Site/name')
    await user.keyboard('{ArrowLeft}')
    expect(outline()).toBe('Site Build .Walls .Done Party')
    expect(rowOf('Site').getAttribute('aria-expanded')).toBe('false')
    // Row numbers stay the same, because predecessors refer to them.
    expect(textOf('Walls', 'predecessors')).toBe('3FS')
    await user.keyboard('{ArrowRight}')
    expect(outline()).toBe(ALL)
  })

  it('mirrors the arrow keys from right to left', async () => {
    document.documentElement.style.direction = 'rtl'
    const { user } = renderChart()
    act(() => cellOf('Survey', 'name').focus())
    await user.click(cellOf('Survey', 'name'))
    await user.keyboard('{ArrowLeft}')
    expect(focusedCell()).toBe('Survey/start')
    document.documentElement.style.direction = ''
  })

  it('mirrors the keys for summaries, headers, widths and levels too', async () => {
    document.documentElement.style.direction = 'rtl'
    try {
      const { user } = renderChart()
      act(() => cellOf('Site', 'name').focus())
      await user.keyboard('{ArrowRight}')
      expect(outline()).toBe('Site Build .Walls .Done Party')
      await user.keyboard('{ArrowLeft}')
      expect(outline()).toBe(ALL)
      await user.keyboard('{ArrowUp}{ArrowLeft}')
      expect(focusedCell()).toBe('header/start')
      const width = Number.parseInt(cellOf('Site', 'name').style.width, 10)
      await user.keyboard('{ArrowRight}{Alt>}{ArrowLeft}{/Alt}')
      expect(cellOf('Site', 'name').style.width).toBe(`${width + 16}px`)
      await user.click(cellOf('Party', 'name'))
      await user.keyboard('{Alt>}{Shift>}{ArrowLeft}{/Shift}{/Alt}')
      expect(outline()).toBe('Site .Survey .Clear Build .Walls .Done .Party')
      await user.keyboard('{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}')
      expect(outline()).toBe(ALL)
    } finally {
      document.documentElement.style.direction = ''
    }
  })

  it('selects with Space, Shift and Ctrl', async () => {
    const { user } = renderChart()
    act(() => cellOf('Site', 'name').focus())
    await user.keyboard('{ArrowDown} ')
    expect(selection()).toBe('Survey')
    await user.keyboard('{Shift>}{ArrowDown}{ArrowDown}{/Shift}')
    expect(selection()).toBe('Survey Clear Build')
    await user.keyboard('{Control>}a{/Control}')
    expect(selection()).toBe(names(['Site', 'Survey', 'Clear', 'Build', 'Walls', 'Done', 'Party']))
    await user.click(cellOf('Clear', 'name'))
    expect(selection()).toBe('Clear')
    await user.keyboard('{Shift>}')
    await user.click(cellOf('Walls', 'name'))
    await user.keyboard('{/Shift}{Control>}')
    await user.click(cellOf('Build', 'name'))
    await user.keyboard('{/Control}')
    expect(selection()).toBe('Clear Walls')
  })

  it('resizes columns from the header', async () => {
    const { user } = renderChart()
    act(() => cellOf('Site', 'name').focus())
    await user.keyboard('{ArrowUp}{Alt>}{ArrowRight}{ArrowRight}{/Alt}')
    expect(cellOf('Site', 'name').style.width).toBe('292px')
    await user.keyboard(`{Alt>}${'{ArrowLeft}'.repeat(30)}{/Alt}`)
    expect(cellOf('Site', 'name').style.width).toBe('60px')
  })
})

describe('editing in place', () => {
  it('starts with F2, saves with Enter and cancels with Escape', async () => {
    const { user, onChange } = renderChart()
    act(() => cellOf('Party', 'name').focus())
    await user.click(cellOf('Party', 'name'))
    await user.keyboard('{F2}')
    const input = screen.getByRole<HTMLInputElement>('textbox', { name: 'Task, Party' })
    expect(document.activeElement).toBe(input)
    await user.keyboard('Feast{Escape}')
    expect(textOf('Party', 'name')).toBe('Party')
    expect(focusedCell()).toBe('Party/name')
    expect(onChange).not.toHaveBeenCalled()
    await user.keyboard('{Enter}Feast{Enter}')
    expect(textOf('Party', 'name')).toBe('Feast')
    expect(focusedCell()).toBe('Party/name')
    expect(onChange).toHaveBeenCalledOnce()
  })

  it('saves and moves on with Tab, and saves when the focus leaves', async () => {
    const { user } = renderChart()
    await user.dblClick(cellOf('Party', 'duration'))
    await user.keyboard('2d{Tab}')
    expect(textOf('Party', 'duration')).toBe('2d')
    expect(focusedCell()).toBe('Party/progress')
    await user.keyboard('{F2}40')
    await user.click(button('Collapse all'))
    expect(textOf('Party', 'progress')).toBe('40%')
  })

  it('moves the tasks that follow, and says how many', async () => {
    const { user } = renderChart()
    await edit(user, 'Survey', 'duration', '2d')
    expect(textOf('Walls', 'start')).toBe('Mar 6, 2026, 9:00 AM')
    expect(status()).toBe('Change the duration of “Survey”. 3 other tasks moved.')
  })

  it.each([
    ['duration', 'soon', /Use days, hours or minutes/],
    ['progress', '120', /from 0 to 100/],
    ['name', ' ', /needs a name/],
    ['predecessors', '7XX', /“7XX” is not a row number/],
    ['predecessors', '99', /There is no row 99/],
    ['predecessors', '5', /circle/],
    ['predecessors', '1', /is a summary/],
    ['predecessors', '3', /cannot depend on itself/],
  ])('says in place why %s cannot be "%s"', async (column, text, message) => {
    const { user, onChange } = renderChart()
    await edit(user, 'Clear', column, text)
    expect(errorText()).toMatch(message)
    expect(status()).toMatch(message)
    expect(onChange).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(within(grid()).queryByRole('textbox')).toBeNull()
  })

  it('changes predecessors by row number', async () => {
    const { user } = renderChart()
    await edit(user, 'Party', 'predecessors', '5FS+2d, 2ss')
    expect(textOf('Party', 'predecessors')).toBe('2SS, 5FS+2d')
    expect(textOf('Party', 'start')).toBe('Mar 12, 2026, 9:00 AM')
  })

  it('finds people by name', async () => {
    const { user, current } = renderChart()
    await edit(user, 'Party', 'assignees', 'ana, Ben, ')
    expect(current.data.tasks.at(-1)).toMatchObject({ assignees: [{ id: 'ana', name: 'Ana' }, { id: 'Ben', name: 'Ben' }] })
  })

  it('changes a start with a date and time', async () => {
    const { user, current } = renderChart()
    await user.dblClick(cellOf('Party', 'start'))
    const dialog = screen.getByRole('dialog', { name: 'Start' })
    const date = within(dialog).getByRole('textbox', { name: 'Start' })
    await user.clear(date)
    await user.type(date, '3/5/2026{Enter}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(textOf('Party', 'start')).toBe('Mar 5, 2026, 9:00 AM')
    expect(current.data.tasks.at(-1)).toMatchObject({
      scheduling: { mode: 'auto', constraint: { type: 'startNoEarlierThan', date: '2026-03-05T09:00:00.000Z' } },
    })
    expect(focusedCell()).toBe('Party/start')
  })

  it('refuses an end before the start, and unreadable dates', async () => {
    const { user, onChange } = renderChart()
    await user.dblClick(cellOf('Clear', 'end'))
    const date = screen.getByRole('textbox', { name: 'End' })
    await user.clear(date)
    await user.click(button('Save'))
    expect(screen.getByText(/Enter a date as/)).toBeDefined()
    await user.type(date, '3/2/2026')
    await user.click(button('Save'))
    expect(within(screen.getByRole('dialog')).getByText(/some working time between/)).toBeDefined()
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('marks a milestone as complete from a list', async () => {
    const { user } = renderChart()
    await user.dblClick(cellOf('Done', 'progress'))
    await user.keyboard('{Enter}{ArrowDown}{Enter}')
    expect(textOf('Done', 'progress')).toBe('Complete')
    expect(focusedCell()).toBe('Done/progress')
  })

  it('does not edit what follows from other tasks, or what is locked', async () => {
    const locked = workTask('Party', DAY, { readOnly: true })
    const { user } = renderChart({}, { ...plan, tasks: [...plan.tasks.slice(0, -1), locked] })
    await user.dblClick(cellOf('Site', 'duration'))
    await user.dblClick(cellOf('Party', 'name'))
    expect(within(grid()).queryByRole('textbox')).toBeNull()
    expect(status()).toBe('“Party” is read-only.')
  })

  it('closes when the task is deleted elsewhere, and keeps the focus in the grid', async () => {
    const { user, receive } = renderChart()
    await user.dblClick(cellOf('Party', 'name'))
    receive({ tasks: plan.tasks.slice(0, -1), dependencies: plan.dependencies })
    expect(within(grid()).queryByRole('textbox')).toBeNull()
    expect(focusedCell()).toBe('Done/name')
  })
})

describe('tree operations', () => {
  it('adds a task below and names it at once', async () => {
    const { user } = renderChart()
    await user.click(cellOf('Survey', 'name'))
    await user.click(button('Add task'))
    await user.keyboard('Fence{Enter}')
    expect(outline()).toBe('Site .Survey .Fence .Clear Build .Walls .Done Party')
    await user.keyboard('{Shift>}{Insert}{/Shift}Gate{Enter}')
    expect(outline()).toBe('Site .Survey .Gate .Fence .Clear Build .Walls .Done Party')
  })

  it('indents and outdents with the keyboard', async () => {
    const { user } = renderChart()
    await user.click(cellOf('Party', 'name'))
    await user.keyboard('{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}')
    expect(outline()).toBe('Site .Survey .Clear Build .Walls .Done .Party')
    expect(focusedCell()).toBe('Party/name')
    await user.keyboard('{Alt>}{Shift>}{ArrowLeft}{ArrowUp}{/Shift}{/Alt}')
    expect(outline()).toBe('Site .Survey .Clear Party Build .Walls .Done')
  })

  it('opens a closed summary when something is indented into it', async () => {
    const { user } = renderChart({ defaultExpandedIds: [] })
    expect(outline()).toBe('Site Build Party')
    await user.click(cellOf('Party', 'name'))
    await user.click(button('Indent'))
    expect(outline()).toBe('Site Build .Walls .Done .Party')
  })

  it('explains why indenting under a task with dependencies is blocked', async () => {
    const { user, onChange } = renderChart()
    await user.click(cellOf('Clear', 'name'))
    await user.click(button('Indent'))
    const notice = within(screen.getByRole('list', { name: 'Problems' })).getByRole('listitem')
    expect(notice.textContent).toMatch(/“Clear” cannot go under “Survey”.*summaries cannot have dependencies/)
    expect(status()).toMatch(/cannot go under/)
    expect(onChange).not.toHaveBeenCalled()
    await user.click(button('Dismiss'))
    expect(screen.queryByRole('list', { name: 'Problems' })).toBeNull()
  })

  it('duplicates the selection', async () => {
    const { user } = renderChart()
    await user.click(cellOf('Site', 'name'))
    await user.keyboard('{Control>}d{/Control}{Enter}')
    expect(outline()).toBe('Site .Survey .Clear Site (copy) .Survey .Clear Build .Walls .Done Party')
  })

  it('deletes a task with its dependencies in one change', async () => {
    const { user, onChange } = renderChart()
    await user.click(cellOf('Clear', 'name'))
    await user.keyboard('{Delete}')
    expect(outline()).toBe('Site .Survey Build .Walls .Done Party')
    expect(onChange).toHaveBeenCalledOnce()
    expect(onChange.mock.calls[0]?.[0].dependencies.map(({ before }) => before?.id)).toEqual(['Survey-FS-Clear', 'Clear-FS-Walls'])
    expect(focusedCell()).toBe('Build/name')
  })

  it('asks before it deletes a summary with tasks in it', async () => {
    const { user } = renderChart()
    await user.click(cellOf('Build', 'name'))
    await user.keyboard('{Delete}')
    const dialog = screen.getByRole('alertdialog', { name: 'Delete “Build”?' })
    expect(within(dialog).getByText('The 2 tasks inside will be deleted too.')).toBeDefined()
    await user.click(button('Keep'))
    expect(outline()).toBe(ALL)
    expect(focusedCell()).toBe('Build/name')
    await user.keyboard('{Delete}')
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete' }))
    expect(outline()).toBe('Site .Survey .Clear Party')
    expect(focusedCell()).toBe('Party/name')
  })
})

describe('dragging rows', () => {
  const HEIGHT = 36
  const drag = (name: string, toY: number, end: () => void = () => fireEvent.pointerUp(window, { pointerId: 1 })) => {
    const handle = rowOf(name).querySelector('[data-handle]')
    if (!handle) throw new Error('No handle')
    const point = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientX: 10 }
    fireEvent.pointerDown(handle, { ...point, clientY: 0 })
    fireEvent.pointerMove(window, { ...point, clientY: 10 })
    fireEvent.pointerMove(window, { ...point, clientY: toY })
    const line = grid().querySelector<HTMLElement>('[data-drop]')?.dataset.drop
    end()
    return line
  }

  it('moves a row between others and into a summary', () => {
    renderChart()
    // The lower part of the second row, which is Survey.
    expect(drag('Party', HEIGHT * 1.8)).toBe('after')
    expect(outline()).toBe('Site .Survey .Party .Clear Build .Walls .Done')
    expect(drag('Party', HEIGHT * 4.5)).toBe('inside')
    expect(outline()).toBe('Site .Survey .Clear Build .Walls .Done .Party')
    expect(drag('Build', HEIGHT * 0.1)).toBe('before')
    expect(outline()).toBe('Build .Walls .Done .Party Site .Survey .Clear')
  })

  it('does not drop a summary into itself', () => {
    const { onChange } = renderChart()
    expect(drag('Site', HEIGHT * 1.8)).toBeUndefined()
    expect(onChange).not.toHaveBeenCalled()
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['pointercancel', () => fireEvent.pointerCancel(window, { pointerId: 1 })],
    ['window blur', () => fireEvent.blur(window)],
  ])('changes nothing after %s', (_name, end) => {
    const { onChange } = renderChart()
    drag('Party', HEIGHT * 1.8, end)
    fireEvent.pointerUp(window, { pointerId: 1 })
    expect(grid().querySelector('[data-drop]')).toBeNull()
    expect(outline()).toBe(ALL)
    expect(onChange).not.toHaveBeenCalled()
  })

  const release = () => fireEvent.pointerUp(window, { pointerId: 1 })
  it.each([
    ['the dragged task', 'Party'],
    ['the task under the pointer', 'Survey'],
  ])('changes nothing when %s is deleted during the drag', (_name, deleted) => {
    const { onChange, receive } = renderChart()
    const left = { tasks: plan.tasks.filter(({ id }) => id !== deleted), dependencies: [] }
    const line = drag('Party', HEIGHT * 1.8, () => {
      receive(left)
      release()
    })
    expect(line).toBe('after')
    expect(outline()).toBe(ALL.replace(deleted === 'Party' ? ' Party' : ' .Survey', ''))
    expect(grid().querySelector('[data-drop]')).toBeNull()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('removes its listeners when the chart goes away during the drag', () => {
    const { onChange, unmount } = renderChart()
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    const frames = vi.spyOn(window, 'cancelAnimationFrame')
    const line = drag('Party', HEIGHT * 1.8, unmount)
    expect(line).toBe('after')
    const pointerTypes = ['pointermove', 'pointerup', 'pointercancel', 'blur', 'keydown', 'contextmenu']
    for (const type of pointerTypes) {
      const listeners = added.mock.calls.filter((call) => call[0] === type).map((call) => call[1])
      const gone = removed.mock.calls.filter((call) => call[0] === type).map((call) => call[1])
      expect(listeners.length).toBeGreaterThan(0)
      expect(gone).toEqual(expect.arrayContaining(listeners))
    }
    expect(frames).toHaveBeenCalled()
    release()
    expect(onChange).not.toHaveBeenCalled()
  })
})

it('keeps working while the dates are missing because of a circle', async () => {
  const { user } = renderChart({}, { ...plan, dependencies: [link('Survey', 'Clear'), link('Clear', 'Survey')] })
  expect(screen.getByText(/depend on each other in a circle: .*“Survey”.*→/)).toBeDefined()
  expect(textOf('Clear', 'start')).toBe('')
  await edit(user, 'Survey', 'predecessors', ' ')
  expect(textOf('Clear', 'start')).toBe('Mar 3, 2026, 9:00 AM')
  expect(screen.queryByText(/in a circle/)).toBeNull()
})
