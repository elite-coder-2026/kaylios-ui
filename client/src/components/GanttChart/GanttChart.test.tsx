import { act, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { render } from '@testing-library/react'
import { ThemeProvider } from 'styled-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lightTheme as calendarTheme } from '../EventCalendar/theme/lightTheme'
import { button, cellOf, grid, outline, plan, renderChart, scroller, status, textOf } from './components/testHost'
import { everyDay, officeCalendar, OFFICE_HOURS } from './engine/testCalendars.ts'
import { link, summary, workTask } from './engine/testTasks.ts'
import { GanttChart } from './GanttChart'
import { darkTheme } from './theme/darkTheme'

const DAY = 480
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
})
const isDisabled = (name: string) => button(name).getAttribute('aria-disabled') === 'true'
const closed = () => {
  let open = () => {}
  const wait = new Promise<void>((resolve) => {
    open = resolve
  })
  return { wait, open: () => act(async () => open()) }
}
const rename = async (user: ReturnType<typeof renderChart>['user'], from: string, to: string) => {
  await user.dblClick(cellOf(from, 'name'))
  await user.keyboard(`${to}{Enter}`)
}

describe('saving', () => {
  it('shows a change before it is saved, and does not flicker when the save ends', async () => {
    const { user, gate } = renderChart()
    const door = closed()
    gate.wait = door.wait
    const seen: string[] = []
    await rename(user, 'Party', 'Feast')
    const observer = new MutationObserver(() => seen.push(textOf('Party', 'name')))
    observer.observe(grid(), { subtree: true, childList: true, characterData: true })
    expect(textOf('Party', 'name')).toBe('Feast')
    await door.open()
    observer.disconnect()
    expect(textOf('Party', 'name')).toBe('Feast')
    expect(seen).not.toContain('Party')
  })

  it('takes a failed change back and says so', async () => {
    const { user, gate } = renderChart()
    gate.shouldFail = true
    await rename(user, 'Party', 'Feast')
    await waitFor(() => expect(textOf('Party', 'name')).toBe('Party'))
    expect(screen.getByRole('listitem').textContent).toMatch(/could not be saved and was undone: Rename “Party”\. Offline\./)
    expect(status()).toMatch(/could not be saved/)
    expect(isDisabled('Undo')).toBe(true)
  })

  it('finishes what was started when the chart goes away', async () => {
    const { user, gate, onChange, unmount } = renderChart()
    const door = closed()
    gate.wait = door.wait
    await rename(user, 'Party', 'Feast')
    await rename(user, 'Walls', 'Bricks')
    expect(onChange).toHaveBeenCalledTimes(1)
    unmount()
    await door.open()
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('does not send what depends on a save that fails after the chart is gone', async () => {
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {})
    const sent: (string | undefined)[] = []
    let fail = () => {}
    const { user, unmount } = renderChart({
      onChange: (changes) => {
        sent.push(changes.tasks[0]?.after?.name)
        if (sent.length > 1) return Promise.resolve()
        return new Promise((_resolve, reject) => {
          fail = () => reject(new Error('Offline.'))
        })
      },
    })
    await rename(user, 'Party', 'Feast')
    await rename(user, 'Party', 'Gala')
    await rename(user, 'Walls', 'Bricks')
    unmount()
    await act(async () => fail())
    expect(sent).toEqual(['Feast', 'Bricks'])
    expect(logged).not.toHaveBeenCalled()
  })
})

describe('Strict Mode', () => {
  it('saves once, undoes once, and takes a failed save back once', async () => {
    const { user, gate, onChange, current } = renderChart({}, plan, { isStrict: true })
    await rename(user, 'Party', 'Feast')
    await waitFor(() => expect(current.data.tasks.at(-1)?.name).toBe('Feast'))
    expect(onChange).toHaveBeenCalledTimes(1)
    await user.click(button('Undo'))
    await waitFor(() => expect(current.data.tasks.at(-1)?.name).toBe('Party'))
    expect(textOf('Party', 'name')).toBe('Party')
    expect(onChange).toHaveBeenCalledTimes(2)
    expect([isDisabled('Undo'), isDisabled('Redo')]).toEqual([true, false])

    gate.shouldFail = true
    await rename(user, 'Party', 'Gala')
    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(1))
    expect(textOf('Party', 'name')).toBe('Party')
    expect(current.data.tasks.at(-1)?.name).toBe('Party')
    expect(onChange).toHaveBeenCalledTimes(3)
    // Nothing is left waiting that would block the next save.
    gate.shouldFail = false
    await rename(user, 'Party', 'Ball')
    await waitFor(() => expect(current.data.tasks.at(-1)?.name).toBe('Ball'))
    expect(onChange).toHaveBeenCalledTimes(4)
  })
})

describe('undo', () => {
  it('works from the toolbar, the keyboard and the ref', async () => {
    const { user, ref } = renderChart()
    expect(isDisabled('Undo')).toBe(true)
    await rename(user, 'Party', 'Feast')
    await user.click(button('Undo'))
    expect(textOf('Party', 'name')).toBe('Party')
    expect(status()).toBe('Undone: Rename “Party”.')
    await user.click(cellOf('Party', 'name'))
    await user.keyboard('{Control>}{Shift>}z{/Shift}{/Control}')
    expect(textOf('Party', 'name')).toBe('Feast')
    await act(async () => {
      ref.current?.undo()
      ref.current?.redo()
      ref.current?.undo()
    })
    expect(textOf('Party', 'name')).toBe('Party')
  })

  it('leaves the shortcut to a text field that is being edited', async () => {
    const { user, onChange } = renderChart()
    await rename(user, 'Party', 'Feast')
    await user.keyboard('{F2}{Control>}z{/Control}{Escape}')
    expect(textOf('Party', 'name')).toBe('Feast')
    expect(onChange).toHaveBeenCalledOnce()
  })
})

describe('controlled and uncontrolled', () => {
  it('opens and closes summaries on its own, and reports it', async () => {
    const onExpandedChange = vi.fn<(ids: string[]) => void>()
    const { user, ref } = renderChart({ defaultExpandedIds: ['Site'], onExpandedChange })
    expect(outline()).toBe('Site .Survey .Clear Build Party')
    await user.click(button('Expand all'))
    expect(onExpandedChange).toHaveBeenLastCalledWith(['Site', 'Build'])
    act(() => ref.current?.collapseAll())
    expect(outline()).toBe('Site Build Party')
    act(() => ref.current?.expandAll())
    expect(outline()).toBe('Site .Survey .Clear Build .Walls .Done Party')
  })

  it('leaves both to the application when it controls them', async () => {
    const onExpandedChange = vi.fn<(ids: string[]) => void>()
    const onSelectionChange = vi.fn<(ids: string[]) => void>()
    const { user, rerender } = renderChart({ expandedIds: ['Site'], selectedIds: ['Party'], onExpandedChange, onSelectionChange })
    await user.click(button('Collapse all'))
    expect(onExpandedChange).toHaveBeenCalledWith([])
    expect(outline()).toBe('Site .Survey .Clear Build Party')
    await user.click(cellOf('Survey', 'name'))
    expect(onSelectionChange).toHaveBeenCalledWith(['Survey'])
    const selected = () => screen.getAllByRole('row', { selected: true }).map((row) => row.dataset.task)
    expect(selected()).toEqual(['Party'])
    rerender({ expandedIds: [], selectedIds: ['Site'] })
    expect(outline()).toBe('Site Build Party')
    expect(selected()).toEqual(['Site'])
  })

  it('starts with a default selection', () => {
    renderChart({ defaultSelectedIds: ['Clear', 'gone'] })
    expect(screen.getAllByRole('row', { selected: true })).toHaveLength(1)
  })
})

describe('permissions', () => {
  it.each([
    ['readOnly', { readOnly: true }],
    ['no onChange', { onChange: undefined }],
  ])('cannot be edited with %s', async (_name, props) => {
    const { user } = renderChart(props)
    expect(screen.queryByRole('button', { name: 'Add task' })).toBeNull()
    expect(button('Expand all')).toBeDefined()
    await user.dblClick(cellOf('Party', 'name'))
    await user.keyboard('{Delete}{Insert}')
    expect(outline()).toBe('Site .Survey .Clear Build .Walls .Done Party')
    expect(grid().getAttribute('aria-readonly')).toBe('true')
  })

  it('shows the reason from canChange in place', async () => {
    const { user, onChange } = renderChart({ canChange: () => 'The plan is approved.' })
    await rename(user, 'Party', 'Feast')
    expect(screen.getAllByText('The plan is approved.').length).toBeGreaterThan(0)
    await user.keyboard('{Escape}')
    await user.click(button('Duplicate'))
    expect(screen.getByRole('listitem').textContent).toMatch('The plan is approved.')
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('data', () => {
  it('shows loading, errors and an empty project', async () => {
    const onRetry = vi.fn<() => void>()
    const { user, rerender } = renderChart({ isLoading: true }, { tasks: [], dependencies: [] })
    expect(screen.getByText('Loading tasks…')).toBeDefined()
    rerender({ isLoading: false, error: 'No connection.', onRetry })
    await user.click(button('Try again'))
    expect(onRetry).toHaveBeenCalledOnce()
    rerender({ isLoading: false })
    expect(screen.getByText('There are no tasks yet.')).toBeDefined()
    await user.click(button('Add task'))
    await user.keyboard('First{Enter}')
    expect(outline()).toBe('First')
  })

  it('follows a new calendar, project start and locale', () => {
    const { rerender } = renderChart()
    rerender({ projectStart: '2026-03-06T09:00:00Z' })
    expect(textOf('Clear', 'start')).toBe('Mar 9, 2026, 9:00 AM')
    rerender({ projectStart: '2026-03-06T09:00:00Z', calendar: officeCalendar({ week: everyDay(OFFICE_HOURS) }) })
    expect(textOf('Clear', 'start')).toBe('Mar 7, 2026, 9:00 AM')
    rerender({ locale: 'de-DE' })
    expect(textOf('Clear', 'start')).toBe('3. März 2026, 9:00')
  })

  it('warns about records it had to skip, and about a bad locale', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderChart({ locale: 'not a locale' }, { tasks: [workTask('A', DAY), workTask('A', DAY)], dependencies: [link('A', 'gone')] })
    expect(outline()).toBe('A')
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0]?.[0]).toMatch(/already has this ID[\s\S]*"gone" does not exist[\s\S]*not a valid locale/)
  })

  it('shows tasks whose parent is missing or part of a circle, and warns about them', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    renderChart({}, {
      tasks: [workTask('Lost', DAY, { parentId: 'gone' }), summary('X', 'Y'), summary('Y', 'X'), workTask('Leaf', DAY, { parentId: 'X' })],
      dependencies: [],
    })
    expect(outline()).toBe('Lost X .Y .Leaf')
    expect(textOf('Lost', 'start')).toBe('Mar 2, 2026, 9:00 AM')
    expect(warn).toHaveBeenCalledOnce()
    expect(warn.mock.calls[0]?.[0]).toMatch(/task "Lost": .*"gone", does not exist[\s\S]*task "X": .*its own ancestor/)
  })

  it('explains a calendar without working time, and does not crash', () => {
    renderChart({ calendar: officeCalendar({ week: everyDay([]), timeZone: 'Nowhere' }) })
    expect(screen.getByText(/working calendar is not valid/)).toBeDefined()
    expect(textOf('Clear', 'duration')).toBe('2d')
  })

  it('gives its schedule to the application', () => {
    const { ref } = renderChart()
    expect(ref.current?.getSchedule()?.tasks.get('Walls')?.isCritical).toBe(true)
  })
})

it('works in Strict Mode and with the theme of the application', async () => {
  const onChange = vi.fn<() => Promise<void>>(() => Promise.resolve())
  render(
    <StrictMode>
      <ThemeProvider theme={{ eventCalendar: calendarTheme, gantt: darkTheme }}>
        <GanttChart {...plan} calendar={officeCalendar()} projectStart="2026-03-02T09:00:00Z" onChange={onChange} />
      </ThemeProvider>
    </StrictMode>,
  )
  act(() => button('Add task').click())
  await waitFor(() => expect(onChange).toHaveBeenCalledOnce())
  expect(getComputedStyle(scroller().parentElement ?? document.body).colorScheme).toBe('dark')
})
