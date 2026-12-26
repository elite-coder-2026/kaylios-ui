import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, useState } from 'react'
import { vi } from 'vitest'
import { applyChangeSet } from '../engine/changeSet.ts'
import type { ChangeSet } from '../engine/changeSet.ts'
import type { ProjectData } from '../engine/schedule.ts'
import { officeCalendar } from '../engine/testCalendars.ts'
import { link, milestone, summary, workTask } from '../engine/testTasks.ts'
import { GanttChart } from '../GanttChart'
import type { GanttChartHandle, GanttChartProps } from '../GanttChart.types'

const DAY = 480

/**
 * 1 Site: 2 Survey (1d), 3 Clear (2d, after Survey)
 * 4 Build: 5 Walls (3d, after Clear), 6 Done (milestone, after Walls)
 * 7 Party (1d)
 */
export const plan: ProjectData = {
  tasks: [
    summary('Site'),
    workTask('Survey', DAY, { parentId: 'Site', progress: 50, assignees: [{ id: 'ana', name: 'Ana' }] }),
    workTask('Clear', 2 * DAY, { parentId: 'Site' }),
    summary('Build'),
    workTask('Walls', 3 * DAY, { parentId: 'Build' }),
    milestone('Done', { parentId: 'Build' }),
    workTask('Party', DAY),
  ],
  dependencies: [link('Survey', 'Clear'), link('Clear', 'Walls'), link('Walls', 'Done')],
}

/** An application that keeps its project. Saves wait for `gate.wait`, and fail when it says so. */
export const renderChart = (props: Partial<GanttChartProps> = {}, initial: ProjectData = plan, { isStrict = false } = {}) => {
  const ref = createRef<GanttChartHandle>()
  const gate = { shouldFail: false, wait: Promise.resolve() }
  const onChange = vi.fn<(changes: ChangeSet) => void>()
  const current = { data: initial, set: (() => undefined) as (next: ProjectData) => void }
  const Host = (extra: Partial<GanttChartProps>) => {
    const [data, setData] = useState(initial)
    current.set = (next) => {
      current.data = next
      setData(next)
    }
    return (
      <GanttChart
        ref={ref}
        tasks={data.tasks}
        dependencies={data.dependencies}
        calendar={calendar}
        projectStart="2026-03-02T09:00:00Z"
        locale="en-US"
        onChange={async (changes) => {
          onChange(changes)
          await gate.wait
          if (gate.shouldFail) throw new Error('Offline.')
          const applied = applyChangeSet(current.data, changes)
          if (!applied.ok) throw new Error(applied.message)
          current.set(applied)
        }}
        {...props}
        {...extra}
      />
    )
  }
  const view = render(<Host />, { reactStrictMode: isStrict })
  return {
    user: userEvent.setup(),
    ref,
    gate,
    onChange,
    current,
    receive: (data: ProjectData) => act(() => current.set(data)),
    rerender: (extra: Partial<GanttChartProps>) => view.rerender(<Host {...extra} />),
    unmount: view.unmount,
  }
}
const calendar = officeCalendar()

export const grid = () => screen.getByRole('treegrid', { name: 'Tasks' })
export const scroller = (): HTMLElement => {
  const element = grid().closest<HTMLElement>('[data-scroller]')
  if (!element) throw new Error('No scroller')
  return element
}
export const timeline = () => screen.getByRole('group', { name: 'Timeline' })
export const findBar = (name: string): HTMLElement | null => timeline().querySelector<HTMLElement>(`[data-bar="${name}"]`)
export const barOf = (name: string): HTMLElement => {
  const bar = findBar(name)
  if (!bar) throw new Error(`No bar ${name}`)
  return bar
}
export const rowOf = (name: string): HTMLElement => {
  const row = grid().querySelector<HTMLElement>(`[data-task="${name}"]`)
  if (!row) throw new Error(`No row ${name}`)
  return row
}
export const cellOf = (name: string, column: string): HTMLElement => {
  const cell = rowOf(name).querySelector<HTMLElement>(`[data-column="${column}"]`)
  if (!cell) throw new Error(`No cell ${name} ${column}`)
  return cell
}
export const plain = (text: string | null | undefined): string => (text ?? '').replaceAll(/\s/g, ' ')
export const textOf = (name: string, column: string): string => plain(cellOf(name, column).textContent)
/** The rows from top to bottom, each with a dot for every level it is indented. */
export const outline = (): string =>
  within(grid())
    .getAllByRole('row')
    .filter((row) => row.dataset.task !== undefined)
    .map((row) => {
      const name = plain(row.querySelector('[data-column="name"]')?.textContent)
      return '.'.repeat(Number(row.getAttribute('aria-level')) - 1) + name
    })
    .join(' ')
export const button = (name: string) => screen.getByRole('button', { name })
export const status = (): string => plain(screen.getByRole('status').textContent)
/** The task and column that have the focus. */
export const focusedCell = (): string => {
  const element = document.activeElement
  if (!(element instanceof HTMLElement)) return ''
  const row = element.closest<HTMLElement>('[data-task]')?.dataset.task
  return `${row ?? 'header'}/${element.dataset.column ?? element.dataset.header ?? element.tagName}`
}
