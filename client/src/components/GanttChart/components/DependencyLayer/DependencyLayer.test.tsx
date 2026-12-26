import { act, fireEvent, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { constrained, link, summary, workTask } from '../../engine/testTasks.ts'
import type { Dependency, GanttTask } from '../../engine/types.ts'
import { ROW_HEIGHT } from '../../timeline/metrics'
import { barOf, button, plain, plan, renderChart, rowOf, scroller, status, timeline } from '../testHost'

const DAY = 480
const DAY_PX = 40
const HEADER = 56
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(800)
  // The rows begin below the header, and move up when the chart scrolls.
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
    const scrolled = this.closest('[data-scroller]')?.scrollTop ?? 0
    return this.dataset.drawing === undefined ? new DOMRect(0, 0, 800, 600) : new DOMRect(0, HEADER - scrolled, 800, 600)
  })
})

const px = (text: string | undefined) => Number.parseFloat(text ?? '')
const layer = () => timeline().querySelector<SVGElement>('[data-links]')
const linkIds = () => [...timeline().querySelectorAll<SVGElement>('[data-link-id]')].map(({ dataset }) => dataset.linkId)
const part = (id: string, name: string) => timeline().querySelector<SVGElement>(`[data-link-id="${id}"] [data-${name}]`)
const pathOf = (id: string) => part(id, 'line')?.getAttribute('d') ?? ''
const numbers = (path: string) => (path.match(/-?\d+/g) ?? []).map(Number)
const settle = () => act(async () => undefined)

const trackLeft = (name: string) => px(barOf(name).parentElement?.parentElement?.style.insetInlineStart)
/** Where one end of a bar is on the screen. */
const place = (name: string, side: 'start' | 'end') => {
  const { style, parentElement } = barOf(name)
  const start = px(style.insetInlineStart) + trackLeft(name)
  return { clientX: side === 'start' ? start : start + (px(style.width) || 20), clientY: HEADER + px(parentElement?.style.top) + 16 }
}
const mouse = { pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0 }
const begin = (name: string, side: 'start' | 'end') => {
  const handle = barOf(name).querySelector(`[data-link="${side}"]`)
  if (!handle) throw new Error(`No handle on ${name}`)
  const at = place(name, side)
  fireEvent.pointerDown(handle, { ...mouse, ...at })
  fireEvent.pointerMove(window, { ...mouse, clientX: at.clientX + (side === 'end' ? 8 : -8), clientY: at.clientY + 8 })
}
const moveTo = (name: string, side: 'start' | 'end') => fireEvent.pointerMove(window, { ...mouse, ...place(name, side) })
const drop = () => fireEvent.pointerUp(window, { pointerId: 1 })
const tooltip = () => plain(screen.queryByRole('tooltip')?.textContent)
const linksIn = (dependencies: readonly Dependency[]) => dependencies.map(({ fromId, type, toId, lagMinutes }) => `${fromId} ${type} ${toId} ${lagMinutes}`)

describe('the links', () => {
  it('are in one SVG, and go from bar to bar', () => {
    renderChart()
    expect(timeline().querySelectorAll('svg')).toHaveLength(1)
    expect(linkIds()).toEqual(['Survey-FS-Clear', 'Clear-FS-Walls', 'Walls-FS-Done'])
    const [x, y] = numbers(pathOf('Survey-FS-Clear'))
    expect(x).toBe(Math.round(px(barOf('Survey').style.insetInlineStart) + px(barOf('Survey').style.width)))
    expect(y).toBe(ROW_HEIGHT + 16)
    const tip = pathOf('Survey-FS-Clear').split('L').at(-2)
    expect(numbers(tip ?? '')).toEqual([Math.round(px(barOf('Clear').style.insetInlineStart)), 2 * ROW_HEIGHT + 16])
  })

  it('go to the summary when one end is inside it and it is closed, and vanish when both are', () => {
    renderChart({ expandedIds: ['Site'] })
    expect(linkIds()).toEqual(['Survey-FS-Clear', 'Clear-FS-Walls'])
    // Build is the fourth row, and starts where Walls does.
    const tip = pathOf('Clear-FS-Walls').split('L').at(-2)
    expect(numbers(tip ?? '')).toEqual([Math.round(px(barOf('Build').style.insetInlineStart)), 3 * ROW_HEIGHT + 16])
  })

  it('follow a bar while it is dragged', () => {
    renderChart()
    const before = numbers(pathOf('Survey-FS-Clear'))
    fireEvent.pointerDown(barOf('Survey'), { ...mouse, clientX: 300, clientY: 100 })
    fireEvent.pointerMove(window, { ...mouse, clientX: 300 + DAY_PX, clientY: 100 })
    expect((numbers(pathOf('Survey-FS-Clear'))[0] ?? 0) - (before[0] ?? 0)).toBe(DAY_PX)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(numbers(pathOf('Survey-FS-Clear'))).toEqual(before)
  })

  it('are only drawn where they cross the visible rows', () => {
    const tasks: GanttTask[] = Array.from({ length: 2000 }, (_, index) => workTask(`T${index}`, DAY))
    const dependencies = [...tasks.slice(1).map((_, index) => link(`T${index}`, `T${index + 1}`)), link('T0', 'T1999', 'SS')]
    renderChart({}, { tasks, dependencies })
    expect(linkIds().length).toBeLessThan(60)
    expect(px(layer()?.style.height)).toBeLessThan(60 * ROW_HEIGHT)
    // It starts in view and ends far below.
    expect(linkIds()).toContain('T0-SS-T1999')
    expect(linkIds()).not.toContain('T900-FS-T901')
  })

  it('are not drawn far before or after the visible dates', () => {
    const late = (id: string) => workTask(id, DAY, constrained('startNoEarlierThan', '2029-03-05T09:00:00Z'))
    renderChart({}, { tasks: [workTask('A', DAY), workTask('B', DAY), late('C'), late('D')], dependencies: [link('A', 'B'), link('C', 'D')] })
    expect(linkIds()).toEqual(['A-FS-B'])
  })

  it('are missing when nothing can be scheduled', () => {
    renderChart({}, { ...plan, dependencies: [link('Survey', 'Clear'), link('Clear', 'Survey')] })
    expect(layer()).toBeNull()
  })
})

describe('drawing a link', () => {
  it.each([
    ['end', 'start', 'FS'],
    ['end', 'end', 'FF'],
    ['start', 'start', 'SS'],
    ['start', 'end', 'SF'],
  ] as const)('from the %s to the %s makes %s', async (from, to, type) => {
    const { current, onChange } = renderChart()
    begin('Party', from)
    expect(tooltip()).toBe('Drop on the start or end of another task.')
    moveTo('Survey', to)
    expect(tooltip()).toContain('Party → Survey')
    expect(tooltip()).toContain(`(${type})`)
    expect(onChange).not.toHaveBeenCalled()
    drop()
    await settle()
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(linksIn(current.data.dependencies).at(-1)).toBe(`Party ${type} Survey 0`)
    expect(timeline().querySelector('[data-draft]')).toBeNull()
  })

  it.each([
    ['a duplicate', 'Survey', 'Clear', 'start', /already have a dependency of this type/],
    ['a link to itself', 'Survey', 'Survey', 'start', /cannot depend on itself/],
    ['a summary', 'Party', 'Build', 'start', /“Build” is a summary/],
    ['a circle', 'Walls', 'Survey', 'start', /would make a circle/],
  ] as const)('refuses %s, and says so before and after the drop', async (_, from, to, side, reason) => {
    const { onChange } = renderChart()
    begin(from, 'end')
    moveTo(to, side)
    expect(tooltip()).toMatch(reason)
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
    expect(status()).toMatch(reason)
  })

  it('refuses a locked task as the end, but not as the beginning', async () => {
    const { current } = renderChart({}, { tasks: [workTask('A', DAY), workTask('B', DAY, { readOnly: true })], dependencies: [] })
    begin('A', 'end')
    moveTo('B', 'start')
    expect(tooltip()).toContain('“B” is read-only.')
    drop()
    begin('B', 'end')
    moveTo('A', 'start')
    drop()
    await settle()
    expect(linksIn(current.data.dependencies)).toEqual(['B FS A 0'])
  })

  it.each([
    ['Escape', () => fireEvent.keyDown(window, { key: 'Escape' })],
    ['pointercancel', () => fireEvent.pointerCancel(window, { pointerId: 1 })],
    ['window blur', () => fireEvent.blur(window)],
  ])('ends without a link after %s', async (_, end) => {
    const { onChange } = renderChart()
    begin('Party', 'end')
    moveTo('Survey', 'start')
    end()
    expect(timeline().querySelector('[data-draft]')).toBeNull()
    expect(status()).toBe('The link was cancelled.')
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does nothing when it is dropped beside a bar or on the header', async () => {
    const { onChange } = renderChart()
    begin('Party', 'end')
    fireEvent.pointerMove(window, { ...mouse, clientX: 700, clientY: 100 })
    drop()
    begin('Party', 'end')
    fireEvent.pointerMove(window, { ...mouse, clientX: place('Survey', 'start').clientX, clientY: HEADER - 10 })
    expect(tooltip()).toBe('Drop on the start or end of another task.')
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('does not drop on a row that is hidden behind the header', async () => {
    const { onChange } = renderChart()
    begin('Party', 'end')
    // Survey is now where the header is.
    act(() => {
      scroller().scrollTop = 2 * ROW_HEIGHT
      fireEvent.scroll(scroller())
    })
    const { clientX, clientY } = place('Survey', 'start')
    expect(clientY - 2 * ROW_HEIGHT).toBeLessThan(HEADER)
    fireEvent.pointerMove(window, { ...mouse, clientX, clientY: clientY - 2 * ROW_HEIGHT })
    expect(tooltip()).toBe('Drop on the start or end of another task.')
    // Clear is the first row below it.
    const clear = place('Clear', 'start')
    fireEvent.pointerMove(window, { ...mouse, clientX: clear.clientX, clientY: clear.clientY - 2 * ROW_HEIGHT })
    expect(tooltip()).toContain('Party → Clear')
    fireEvent.keyDown(window, { key: 'Escape' })
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('ends when its task is deleted, and when the target is deleted it has none', async () => {
    const { onChange, receive } = renderChart()
    begin('Party', 'end')
    moveTo('Survey', 'start')
    receive({ tasks: plan.tasks.filter(({ id }) => id !== 'Survey'), dependencies: [] })
    expect(tooltip()).not.toContain('Survey')
    receive({ tasks: plan.tasks.filter(({ id }) => id !== 'Party'), dependencies: plan.dependencies })
    expect(timeline().querySelector('[data-draft]')).toBeNull()
    expect(status()).toBe('The link was cancelled, because the project changed.')
    drop()
    await settle()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('removes its listeners when the chart goes away', () => {
    const { unmount, onChange } = renderChart()
    const scrolling = scroller()
    const added = [vi.spyOn(window, 'addEventListener'), vi.spyOn(scrolling, 'addEventListener')]
    const removed = [vi.spyOn(window, 'removeEventListener'), vi.spyOn(scrolling, 'removeEventListener')]
    begin('Party', 'end')
    moveTo('Survey', 'start')
    const types = ['pointermove', 'pointerup', 'pointercancel', 'blur', 'keydown', 'contextmenu', 'scroll']
    const listenersOf = (type: string) => added.flatMap(({ mock }) => mock.calls).filter((call) => call[0] === type).map((call) => call[1])
    const listeners = types.map(listenersOf)
    unmount()
    listeners.forEach((list, index) => {
      expect(list.length).toBeGreaterThan(0)
      const gone = removed.flatMap(({ mock }) => mock.calls).filter((call) => call[0] === types[index]).map((call) => call[1])
      expect(gone).toEqual(expect.arrayContaining(list))
    })
    drop()
    expect(onChange).not.toHaveBeenCalled()
  })

  it('works in Strict Mode', async () => {
    const { onChange } = renderChart({}, plan, { isStrict: true })
    begin('Party', 'end')
    moveTo('Survey', 'start')
    drop()
    await settle()
    expect(onChange).toHaveBeenCalledTimes(1)
  })
})

describe('editing a link', () => {
  const open = (id: string) => {
    const hit = part(id, 'hit')
    if (!hit) throw new Error(`Cannot click ${id}`)
    fireEvent.click(hit, { clientX: 200, clientY: 120 })
  }

  it('opens an editor that changes it, and gives the focus to the bar at its end', async () => {
    const { user, current, onChange } = renderChart()
    open('Survey-FS-Clear')
    expect(screen.getByRole('dialog', { name: 'Dependency' }).textContent).toContain('Survey → Clear')
    const lag = screen.getByRole('textbox', { name: 'Lag' })
    await user.clear(lag)
    await user.type(lag, '1d{Enter}')
    await settle()
    expect(linksIn(current.data.dependencies)[0]).toBe('Survey FS Clear 480')
    expect(onChange).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(barOf('Clear'))
  })

  it('deletes it, and does not open again after an undo', async () => {
    const { user, current } = renderChart()
    open('Survey-FS-Clear')
    await user.click(screen.getAllByRole('button', { name: 'Delete' }).at(-1) ?? button('Delete'))
    await settle()
    expect(linksIn(current.data.dependencies)).toEqual(['Clear FS Walls 0', 'Walls FS Done 0'])
    await user.click(button('Undo'))
    expect(linkIds()).toContain('Survey-FS-Clear')
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('closes when the link goes away, and stays closed when it comes back', () => {
    const { receive } = renderChart()
    open('Survey-FS-Clear')
    receive({ ...plan, dependencies: plan.dependencies.slice(1) })
    expect(screen.queryByRole('dialog')).toBeNull()
    receive(plan)
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('changes nothing with Escape', async () => {
    const { user, onChange } = renderChart()
    open('Clear-FS-Walls')
    await user.type(screen.getByRole('textbox', { name: 'Lag' }), '5{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(barOf('Walls'))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('is not possible for locked tasks or in a chart that is read-only', () => {
    const { rerender } = renderChart({}, {
      tasks: [summary('S'), workTask('A', DAY, { parentId: 'S' }), workTask('B', DAY, { readOnly: true }), workTask('C', DAY)],
      dependencies: [link('A', 'B'), link('A', 'C')],
    })
    expect([part('A-FS-B', 'hit'), part('A-FS-C', 'hit')].map(Boolean)).toEqual([false, true])
    rerender({ readOnly: true })
    expect(part('A-FS-C', 'hit')).toBeNull()
    expect(barOf('A').querySelector('[data-link]')).toBeNull()
    expect(rowOf('A')).toBeDefined()
  })
})
