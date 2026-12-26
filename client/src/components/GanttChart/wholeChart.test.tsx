import { act, render, screen, waitFor, within } from '@testing-library/react'
import { ThemeProvider } from 'styled-components'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lightTheme as calendarTheme } from '../EventCalendar'
import { barOf, cellOf, findBar, focusedCell, grid, outline, plan, renderChart, rowOf, scroller, status, textOf, timeline } from './components/testHost'
import { officeCalendar } from './engine/testCalendars.ts'
import { link, milestone, summary, workTask } from './engine/testTasks.ts'
import type { Dependency, GanttTask } from './engine/types.ts'
import { GanttChart } from './GanttChart'
import { darkTheme } from './theme/darkTheme'
import { lightTheme } from './theme/lightTheme'
import { ROW_HEIGHT } from './timeline/metrics'

const DAY = 480
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
})

it('can be used from start to end with only the keyboard', async () => {
  const { user, current } = renderChart()
  const settled = (check: () => void) => waitFor(check)
  // Tab goes through the toolbar into the task list.
  for (let presses = 0; !grid().contains(document.activeElement); presses += 1) {
    if (presses > 30) throw new Error('The task list cannot be reached with Tab')
    await user.tab()
  }
  expect(focusedCell()).toBe('Site/name')

  // Add a task at the end, name it, and put it under a new summary.
  await user.keyboard('{Control>}{End}{/Control}{Insert}')
  await user.keyboard('Clean up{Enter}')
  await settled(() => expect(outline()).toMatch(/Party Clean up$/))
  await user.keyboard('{Alt>}{Shift>}{ArrowRight}{/Shift}{/Alt}')
  await settled(() => expect(outline()).toMatch(/Party \.Clean up$/))

  // Link it to the milestone in row 6, in the predecessors column.
  await user.keyboard('{End}{ArrowLeft}{F2}6FS+1d{Enter}')
  const added = current.data.tasks.at(-1)
  await settled(() => expect(current.data.dependencies.at(-1)).toMatchObject({ fromId: 'Done', toId: added?.id, type: 'FS', lagMinutes: DAY }))
  expect(textOf(added?.id ?? '', 'start')).toBe('Mar 11, 2026, 9:00 AM')

  // Change it in the editor: Tab from the name to the kind, the duration and the progress.
  await user.keyboard('{Shift>}{Enter}{/Shift}')
  expect(within(screen.getByRole('dialog')).getByRole('textbox', { name: 'Name' })).toBe(document.activeElement)
  await user.tab()
  await user.tab()
  await user.keyboard('{Control>}a{/Control}3d')
  await user.tab()
  await user.keyboard('{Control>}a{/Control}40')
  for (let presses = 0; document.activeElement?.textContent !== 'Save'; presses += 1) {
    if (presses > 10) throw new Error('The dialog cannot be saved with the keyboard')
    await user.tab()
  }
  await user.keyboard('{Enter}')
  await settled(() => expect(current.data.tasks.at(-1)).toMatchObject({ durationMinutes: 3 * DAY, progress: 40 }))
  expect(screen.queryByRole('dialog')).toBeNull()

  // On to the bars, and move one by a day.
  for (let presses = 0; !timeline().contains(document.activeElement); presses += 1) {
    if (presses > 10) throw new Error('The bars cannot be reached with Tab')
    await user.tab()
  }
  expect(document.activeElement).toBe(barOf(added?.id ?? ''))
  await user.keyboard('{ArrowRight}{Enter}')
  await settled(() => expect(textOf(added?.id ?? '', 'start')).toBe('Mar 12, 2026, 9:00 AM'))
  await user.keyboard('{Control>}z{/Control}')
  await settled(() => expect(textOf(added?.id ?? '', 'start')).toBe('Mar 11, 2026, 9:00 AM'))
  expect(status()).toMatch(/^Undo|Undid|undone/i)
})

describe('10,000 tasks and 10,000 dependencies', () => {
  const tasks: GanttTask[] = []
  const dependencies: Dependency[] = []
  for (let index = 0; index < 10_000; index += 1) {
    const group = index - (index % 20)
    tasks.push(index === group ? summary(`T${index}`) : workTask(`T${index}`, DAY, { parentId: `T${group}` }))
    if (index - group > 1) dependencies.push(link(`T${index - 1}`, `T${index}`))
  }
  for (let index = 27; dependencies.length < 10_000; index += 9) {
    if (index % 20 > 0) dependencies.push(link(`T${index - 20}`, `T${index}`, 'SS'))
  }

  it('renders only what is near the visible part, and edits it', async () => {
    expect(dependencies).toHaveLength(10_000)
    const { user, onChange } = renderChart({}, { tasks, dependencies })
    const count = (selector: string) => screen.getByRole('treegrid').parentElement?.parentElement?.querySelectorAll(selector).length ?? 0
    const isBounded = () => {
      expect(count('[data-task]')).toBeGreaterThan(10)
      expect(count('[data-task]')).toBeLessThan(45)
      expect(count('[data-bar]')).toBeLessThan(45)
      expect(count('[data-link-id]')).toBeLessThan(90)
    }
    isBounded()
    act(() => {
      scroller().scrollTop = 5000 * ROW_HEIGHT
      scroller().dispatchEvent(new Event('scroll'))
    })
    isBounded()
    expect(rowOf('T5005')).toBeDefined()
    await user.dblClick(cellOf('T5005', 'duration'))
    await user.keyboard('{Control>}a{/Control}2d{Enter}')
    expect(textOf('T5005', 'duration')).toBe('2d')
    expect(onChange.mock.calls[0]?.[0].moved.length).toBeGreaterThan(5)
  })
})

it.each([
  ['light', lightTheme],
  ['dark', darkTheme],
])('uses the colours of the %s theme', (_, theme) => {
  render(
    <ThemeProvider theme={{ eventCalendar: calendarTheme, gantt: theme }}>
      <GanttChart {...plan} calendar={officeCalendar()} projectStart="2026-03-02T09:00:00Z" onChange={async () => undefined} />
    </ThemeProvider>,
  )
  const probe = document.createElement('div')
  const rgb = (color: string) => {
    probe.style.color = color
    return probe.style.color
  }
  const progress = barOf('Survey').querySelector('[data-progress]')
  if (!progress) throw new Error('No progress')
  expect(getComputedStyle(progress).backgroundColor).toBe(rgb(theme.colors.barProgress))
  expect(getComputedStyle(barOf('Survey')).color).toBe(rgb(theme.colors.text))
})

describe('edge cases', () => {
  it('has tasks of minutes and of years side by side', () => {
    const years = 5 * 260 * DAY
    renderChart({}, { tasks: [workTask('Call', 10), workTask('Tunnel', years), milestone('Open')], dependencies: [link('Call', 'Tunnel'), link('Tunnel', 'Open')] })
    expect(textOf('Call', 'end')).toBe('Mar 2, 2026, 9:10 AM')
    expect(textOf('Tunnel', 'start')).toBe('Mar 2, 2026, 9:10 AM')
    expect(textOf('Tunnel', 'end')).toMatch(/^Feb \d+, 2031/)
    // The short one can still be seen, and the long one is cut off at the rendered part.
    expect(Number.parseFloat(barOf('Call').style.width)).toBe(4)
    expect(Number.parseFloat(barOf('Tunnel').style.width)).toBeLessThan(5000)
  })

  it('shows a single task, an empty summary and an empty project', () => {
    const { receive } = renderChart({}, { tasks: [workTask('Only', DAY)], dependencies: [] })
    expect(findBar('Only')).not.toBeNull()
    receive({ tasks: [summary('Empty')], dependencies: [] })
    expect([textOf('Empty', 'start'), findBar('Empty')]).toEqual(['', null])
    receive({ tasks: [], dependencies: [] })
    expect(screen.getByText('There are no tasks yet.')).toBeDefined()
  })

  it('skips records that cannot be used, and warns about each', () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    renderChart({}, {
      tasks: [workTask('A', DAY), workTask('A', 5 * DAY), workTask('B', DAY)],
      dependencies: [link('A', 'gone'), link('A', 'B')],
    })
    expect(outline()).toBe('A B')
    expect(textOf('B', 'start')).toBe('Mar 3, 2026, 9:00 AM')
    const text = warned.mock.calls.flat().join('\n')
    expect(text).toMatch(/task "A"/)
    expect(text).toMatch(/"gone" does not exist/)
  })

  it('follows a new calendar and project start while a cell and the editor are open', async () => {
    const { user, rerender } = renderChart()
    await user.dblClick(cellOf('Survey', 'duration'))
    rerender({ projectStart: '2026-03-09T09:00:00Z' })
    expect(textOf('Clear', 'start')).toBe('Mar 10, 2026, 9:00 AM')
    await user.keyboard('{Escape}{Shift>}{Enter}{/Shift}')
    const mornings = [{ start: '09:00', end: '13:00' }]
    rerender({ calendar: { ...officeCalendar(), week: { 1: mornings, 2: mornings, 3: mornings, 4: mornings, 5: mornings, 6: [], 7: [] } } })
    expect(textOf('Survey', 'end')).toBe('Mar 3, 2026, 1:00 PM')
    expect(screen.getByRole('dialog')).toBeDefined()
  })
})
