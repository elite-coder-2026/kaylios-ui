import { act, createEvent, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { constrained, summary, workTask } from '../../engine/testTasks.ts'
import type { GanttTask } from '../../engine/types.ts'
import { barOf, button, findBar, plain, plan, renderChart, status, timeline } from '../testHost'

const DAY = 480
/** One day at zoom day. */
const DAY_PX = 40
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
  // The pointer stays far from both edges, so that nothing scrolls on its own.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
})

const px = (text: string | undefined) => Number.parseFloat(text ?? '')
const left = (name: string) => px(barOf(name).style.insetInlineStart)
const width = (name: string) => px(barOf(name).style.width)
const tooltip = () => plain(screen.queryByRole('tooltip')?.textContent)
const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, clientY: 100 }
const ORIGIN = 300

/** Presses a bar or one of its grips, and moves the pointer. */
const drag = (name: string, distance: number, { grip = '', altKey = false } = {}) => {
  const target = grip ? barOf(name).querySelector(`[data-grip="${grip}"]`) : barOf(name)
  if (!target) throw new Error(`No ${grip} on ${name}`)
  fireEvent.pointerDown(target, { ...mouse, clientX: ORIGIN })
  moveBy(distance, altKey)
}
const moveBy = (distance: number, altKey = false) => fireEvent.pointerMove(window, { ...mouse, clientX: ORIGIN + distance, altKey })
const drop = () => fireEvent.pointerUp(window, { pointerId: 1 })
const settle = () => act(async () => undefined)
const taskIn = (tasks: readonly GanttTask[], id: string) => tasks.find((task) => task.id === id)
const startRule = (task: GanttTask | undefined) =>
  task && task.kind !== 'summary' && task.scheduling.mode === 'auto' && task.scheduling.constraint
    ? `${task.scheduling.constraint.type} ${new Date(task.scheduling.constraint.date).toISOString().slice(0, 16)}`
    : 'none'

describe('dragging a bar', () => {
  it('snaps to days, and saves once as one undo step', async () => {
    const { onChange, current, user } = renderChart()
    const before = left('Party')
    drag('Party', 2.25 * DAY_PX)
    expect(left('Party') - before).toBeCloseTo(2 * DAY_PX)
    expect(onChange).not.toHaveBeenCalled()
    drop()
    await settle()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(startRule(taskIn(current.data.tasks, 'Party'))).toBe('startNoEarlierThan 2026-03-04T09:00')
    await user.click(button('Undo'))
    expect(left('Party')).toBeCloseTo(before)
    expect(startRule(taskIn(current.data.tasks, 'Party'))).toBe('none')
  })

  it('does not snap while Alt is down, also when it is pressed at rest', async () => {
    const { current } = renderChart()
    const before = left('Party')
    drag('Party', 2.25 * DAY_PX, { altKey: true })
    expect(left('Party') - before).toBeCloseTo(2.25 * DAY_PX)
    fireEvent.keyUp(window, { key: 'Alt', altKey: false })
    expect(left('Party') - before).toBeCloseTo(2 * DAY_PX)
    fireEvent.keyDown(window, { key: 'Alt', altKey: true })
    drop()
    await settle()
    expect(startRule(taskIn(current.data.tasks, 'Party'))).toBe('startNoEarlierThan 2026-03-04T15:00')
  })

  it.each(['week', 'month'] as const)('snaps to days at zoom %s too', async (zoom) => {
    const { current } = renderChart({ defaultZoom: zoom })
    // A day of pixels, measured on the chart itself.
    const day = left('Clear') - left('Survey')
    fireEvent.pointerDown(barOf('Party'), { ...mouse, clientX: ORIGIN })
    // Past the distance that starts a drag, and back to one day.
    moveBy(100)
    moveBy(day)
    drop()
    await settle()
    expect(startRule(taskIn(current.data.tasks, 'Party'))).toBe('startNoEarlierThan 2026-03-03T09:00')
  })

  it('shows every task that would move, before anything is saved', () => {
    const { onChange } = renderChart()
    const names = ['Survey', 'Clear', 'Done', 'Site', 'Build', 'Party']
    const before = names.map(left)
    drag('Survey', DAY_PX)
    // Walls goes from Thursday to Friday, and Done from Monday to Tuesday. Party depends on nothing.
    expect(names.map((name, index) => Math.round((left(name) - (before[index] ?? 0)) / DAY_PX))).toEqual([1, 1, 1, 1, 1, 0])
    expect(tooltip()).toContain('3 other tasks move')
    expect(tooltip()).toContain('It will start no earlier than this date.')
    expect(tooltip()).toContain('Mar 3, 2026, 9:00 AM')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('renders only the bars that change', () => {
    const rendered: string[] = []
    renderChart({
      renderBarContent: ({ task }) => {
        rendered.push(task.id)
        return task.name
      },
    })
    drag('Party', DAY_PX)
    rendered.length = 0
    moveBy(2 * DAY_PX)
    expect(new Set(rendered)).toEqual(new Set(['Party']))
    rendered.length = 0
    // The same day again.
    moveBy(2.1 * DAY_PX)
    expect(rendered).toEqual([])
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['pointercancel', () => fireEvent.pointerCancel(window, { pointerId: 1 })],
    ['window blur', () => fireEvent.blur(window)],
  ])('changes nothing after %s', async (_, end) => {
    const { onChange } = renderChart()
    const before = [left('Survey'), left('Clear')]
    drag('Survey', 2 * DAY_PX)
    expect(left('Clear')).not.toBeCloseTo(before[1] ?? 0)
    end()
    expect([left('Survey'), left('Clear')]).toEqual(before)
    expect(tooltip()).not.toContain('other tasks')
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
    expect(status()).toBe('“Survey”: change cancelled.')
  })

  it('changes nothing when the bar is put back, or only clicked', async () => {
    const { onChange } = renderChart()
    drag('Party', 2 * DAY_PX)
    moveBy(0)
    drop()
    drag('Party', 2)
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('takes the tasks of a summary along', async () => {
    const { current, onChange } = renderChart()
    drag('Site', DAY_PX)
    drop()
    await settle()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(startRule(taskIn(current.data.tasks, 'Survey'))).toBe('startNoEarlierThan 2026-03-03T09:00')
    expect(startRule(taskIn(current.data.tasks, 'Clear'))).toBe('none')
  })

  it('says why a task with a deadline cannot be moved', async () => {
    const { onChange } = renderChart({}, {
      tasks: [workTask('A', DAY, constrained('finishNoLaterThan', '2026-03-20T17:00:00Z'))],
      dependencies: [],
    })
    const before = left('A')
    drag('A', 2 * DAY_PX)
    expect(tooltip()).toContain('“A” has a deadline')
    expect(left('A')).toBe(before)
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
    expect(screen.getAllByText(/“A” has a deadline/).length).toBeGreaterThan(0)
  })

  it('does nothing in a chart that is read-only, and refuses a task that is', async () => {
    const locked = { tasks: [workTask('A', DAY, { readOnly: true }), workTask('B', DAY)], dependencies: [] }
    const { onChange, rerender } = renderChart({}, locked)
    expect(barOf('A').querySelector('[data-grip]')).toBeNull()
    drag('A', DAY_PX)
    expect(tooltip()).toContain('“A” is read-only.')
    drop()
    rerender({ readOnly: true })
    expect(barOf('B').querySelector('[data-grip]')).toBeNull()
    const before = left('B')
    drag('B', DAY_PX)
    expect(left('B')).toBe(before)
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })
})

describe('the grips', () => {
  it('change the duration, which never gets to zero', async () => {
    const { current } = renderChart()
    drag('Party', DAY_PX, { grip: 'end' })
    expect(width('Party')).toBeCloseTo((32 / 24) * DAY_PX)
    moveBy(-10 * DAY_PX)
    expect(width('Party')).toBeCloseTo((8 / 24) * DAY_PX)
    moveBy(DAY_PX)
    drop()
    await settle()
    expect(taskIn(current.data.tasks, 'Party')).toMatchObject({ durationMinutes: 2 * DAY, scheduling: { mode: 'auto' } })
  })

  it('change the progress in steps of 5, or of 1 with Alt', async () => {
    const { current } = renderChart()
    const full = width('Walls')
    drag('Walls', full * 0.32, { grip: 'progress' })
    expect(tooltip()).toContain('30% complete')
    moveBy(full * 0.32, true)
    expect(tooltip()).toContain('32% complete')
    moveBy(full * 3)
    expect(tooltip()).toContain('100% complete')
    moveBy(full * 0.32)
    drop()
    await settle()
    expect(taskIn(current.data.tasks, 'Walls')).toMatchObject({ progress: 30, durationMinutes: 3 * DAY })
  })
})

describe('the keyboard', () => {
  const press = (key: string, shiftKey = false) => fireEvent.keyDown(document.activeElement ?? document.body, { key, shiftKey })

  it('moves with the arrows and stretches with Shift, and saves all of it with Enter', async () => {
    const { current, onChange } = renderChart()
    act(() => barOf('Survey').focus())
    const before = left('Survey')
    press('ArrowRight')
    press('ArrowRight')
    expect(left('Survey') - before).toBeCloseTo(2 * DAY_PX)
    expect(status()).toMatch(/^Mar 4, 2026, 9:00 AM to Mar 4, 2026, 5:00 PM\. 3 other tasks move\./)
    press('ArrowLeft')
    press('ArrowRight', true)
    expect(onChange).not.toHaveBeenCalled()
    press('Enter')
    await settle()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(taskIn(current.data.tasks, 'Survey')).toMatchObject({ durationMinutes: 2 * DAY })
    expect(startRule(taskIn(current.data.tasks, 'Survey'))).toBe('startNoEarlierThan 2026-03-03T09:00')
    expect(document.activeElement).toBe(barOf('Survey'))
  })

  it('cancels with Escape', async () => {
    const { onChange } = renderChart()
    act(() => barOf('Survey').focus())
    const before = left('Survey')
    press('ArrowRight')
    press('Escape')
    expect(left('Survey')).toBe(before)
    press('Enter')
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('says why nothing moves', () => {
    renderChart({}, { tasks: [workTask('A', DAY, constrained('finishNoLaterThan', '2026-03-20T17:00:00Z'))], dependencies: [] })
    act(() => barOf('A').focus())
    press('ArrowRight')
    expect(status()).toMatch(/“A” has a deadline/)
  })

  it('follows the direction of the page', () => {
    renderChart()
    timeline().style.direction = 'rtl'
    act(() => barOf('Party').focus())
    const before = left('Party')
    press('ArrowLeft')
    expect(left('Party') - before).toBeCloseTo(DAY_PX)
  })
})

describe('a project that changes during an edit', () => {
  it('ends the drag of a task that is deleted', async () => {
    const { receive, onChange } = renderChart()
    drag('Party', DAY_PX)
    receive({ ...plan, tasks: plan.tasks.filter(({ id }) => id !== 'Party') })
    expect(findBar('Party')).toBeNull()
    expect(status()).toBe('The task does not exist any more.')
    moveBy(2 * DAY_PX)
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('ends an edit with the keyboard when the chart becomes read-only', async () => {
    const { rerender, onChange } = renderChart()
    act(() => barOf('Party').focus())
    const before = left('Party')
    fireEvent.keyDown(barOf('Party'), { key: 'ArrowRight' })
    rerender({ readOnly: true })
    expect(left('Party')).toBe(before)
    expect(status()).toBe('“Party” can no longer be changed.')
    fireEvent.keyDown(barOf('Party'), { key: 'Enter' })
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('works out the preview again when another task changes', () => {
    const { receive } = renderChart()
    drag('Survey', DAY_PX)
    const before = left('Clear')
    receive({ ...plan, tasks: plan.tasks.map((task) => (task.id === 'Survey' ? workTask('Survey', 2 * DAY, { parentId: 'Site' }) : task)) })
    expect(left('Clear') - before).toBeCloseTo(DAY_PX)
  })
})

describe('cleaning up', () => {
  const typesOf = (calls: readonly (readonly unknown[])[]) => calls.map(([type, listener]) => [type, listener] as const)

  it.each([
    ['the chart goes away', (unmount: () => void) => unmount()],
    ['the bar is dropped', () => void drop()],
  ])('removes every listener when %s', async (_, end) => {
    const { onChange, unmount } = renderChart()
    const added = vi.spyOn(window, 'addEventListener')
    const removed = vi.spyOn(window, 'removeEventListener')
    drag('Party', DAY_PX)
    const types = ['pointermove', 'pointerup', 'pointercancel', 'blur', 'keydown', 'keyup', 'contextmenu']
    const listeners = typesOf(added.mock.calls).filter(([type]) => types.includes(String(type)))
    expect(new Set(listeners.map(([type]) => type))).toEqual(new Set(types))
    end(unmount)
    await settle()
    expect(typesOf(removed.mock.calls)).toEqual(expect.arrayContaining(listeners))
    const saves = onChange.mock.calls.length
    moveBy(5 * DAY_PX)
    drop()
    await settle()
    expect(onChange).toHaveBeenCalledTimes(saves)
  })

  it('works in Strict Mode', async () => {
    const { onChange } = renderChart({}, plan, { isStrict: true })
    drag('Party', DAY_PX)
    drop()
    await settle()
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

it('keeps the page from scrolling during a drag by touch', () => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] })
  try {
    renderChart({}, { tasks: [summary('S'), workTask('A', DAY, { parentId: 'S' })], dependencies: [] })
    const touchMove = () => {
      const event = createEvent.touchMove(barOf('A'), { cancelable: true })
      fireEvent(barOf('A'), event)
      return event.defaultPrevented
    }
    fireEvent.pointerDown(barOf('A'), { ...mouse, pointerType: 'touch', clientX: ORIGIN })
    expect(touchMove()).toBe(false)
    act(() => vi.advanceTimersByTime(250))
    expect(touchMove()).toBe(true)
  } finally {
    vi.useRealTimers()
  }
})
