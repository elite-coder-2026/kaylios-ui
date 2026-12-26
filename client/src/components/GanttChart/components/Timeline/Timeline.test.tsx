import { act, createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { officeCalendar } from '../../engine/testCalendars.ts'
import { constrained, link, manual, summary, workTask } from '../../engine/testTasks.ts'
import type { ZoomLevel } from '../../timeline/timeScale'
import { barOf, button, findBar, outline, plain, plan, renderChart, rowOf, scroller, status, timeline } from '../testHost'

const DAY = 480
const PANE = 800
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(600)
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(PANE)
})

const px = (text: string | undefined) => Number.parseFloat(text ?? '')
const trackOf = (element: HTMLElement): HTMLElement => {
  const track = element.parentElement?.parentElement
  if (!track) throw new Error('No track')
  return track
}
/** Pixels from the start of the pane. */
const startOf = (name: string) => px(barOf(name).style.insetInlineStart) + px(trackOf(barOf(name)).style.insetInlineStart)
const widthOf = (name: string) => px(barOf(name).style.width)
const scrollbar = (): HTMLElement => {
  const element = timeline().querySelector<HTMLElement>('[data-scrollbar]')
  if (!element) throw new Error('No scrollbar')
  return element
}
const scrollBy = (distance: number) => {
  scrollbar().scrollLeft += distance
  fireEvent.scroll(scrollbar())
}
const wheel = (init: WheelEventInit) => {
  const event = createEvent.wheel(timeline(), { cancelable: true, ...init })
  fireEvent(timeline(), event)
  return event.defaultPrevented
}
const tab = (name: string) => barOf(name).tabIndex

describe('bars', () => {
  it('have the place and width of their dates', () => {
    renderChart()
    // One day is 40 pixels at zoom day. Survey takes Monday 9:00 to 17:00, and Clear starts on Tuesday.
    expect(widthOf('Survey')).toBeCloseTo((8 / 24) * 40)
    expect(startOf('Survey')).toBeCloseTo(32)
    expect(startOf('Clear') - startOf('Survey')).toBeCloseTo(40)
    expect(startOf('Site')).toBeCloseTo(startOf('Survey'))
    expect(widthOf('Site')).toBeCloseTo(startOf('Clear') + widthOf('Clear') - startOf('Survey'))
    // The milestone has its centre at the end of the work before it.
    expect(startOf('Done') + 10).toBeCloseTo(startOf('Walls') + widthOf('Walls'))
    expect(px(barOf('Survey').querySelector<HTMLElement>('[data-progress]')?.style.width)).toBeCloseTo(widthOf('Survey') / 2)
  })

  it('say everything in their names', () => {
    const { rerender } = renderChart()
    expect(plain(barOf('Survey').getAttribute('aria-label'))).toBe(
      'Survey, Mar 2, 2026, 9:00 AM to Mar 2, 2026, 5:00 PM, 50% complete, critical',
    )
    expect(plain(barOf('Party').getAttribute('aria-label'))).toBe('Party, Mar 2, 2026, 9:00 AM to Mar 2, 2026, 5:00 PM, 0% complete')
    expect(plain(barOf('Done').getAttribute('aria-label'))).toMatch(/^Done, milestone, Mar 9, 2026, 5:00 PM, not complete, critical$/)
    rerender({ locale: 'de-DE' })
    expect(plain(barOf('Survey').getAttribute('aria-label'))).toMatch('2. März 2026')
  })

  it('show conflicts, critical work and baselines', () => {
    const { rerender } = renderChart({}, {
      tasks: [
        workTask('A', DAY, { baseline: { start: '2026-03-02T09:00:00Z', end: '2026-03-04T17:00:00Z' } }),
        workTask('B', DAY, manual('2026-03-02T09:00:00Z')),
      ],
      dependencies: [link('A', 'B')],
    })
    expect(barOf('B').querySelector('[data-conflict]')).not.toBeNull()
    expect(barOf('A').querySelector('[data-conflict]')).toBeNull()
    expect(barOf('B').getAttribute('aria-label')).toMatch(/conflict: Its date is fixed/)
    const critical = () => timeline().querySelectorAll('[data-critical="true"]').length
    const baselines = () => timeline().querySelectorAll('[data-baseline]').length
    expect([critical(), baselines()]).toEqual([0, 1])
    rerender({ showCriticalPath: true, showBaselines: false })
    expect(critical()).toBeGreaterThan(0)
    expect(baselines()).toBe(0)
  })

  it('are missing for empty summaries, and when nothing can be scheduled', () => {
    const { receive } = renderChart({}, { tasks: [summary('Empty'), workTask('A', DAY)], dependencies: [] })
    expect(findBar('Empty')).toBeNull()
    expect(findBar('A')).not.toBeNull()
    receive({ tasks: [workTask('A', DAY), workTask('B', DAY)], dependencies: [link('A', 'B'), link('B', 'A')] })
    expect(findBar('A')).toBeNull()
    expect(timeline().querySelectorAll('[data-unit]').length).toBeGreaterThan(0)
  })

  it('can have content of the application', () => {
    renderChart({ renderBarContent: ({ task, schedule }) => `${task.id}: ${schedule.progress}` })
    expect(barOf('Survey').textContent).toBe('Survey: 50')
  })
})

describe('virtualization', () => {
  it('renders a bounded number of rows in a large project, wherever it is scrolled', () => {
    renderChart({}, { tasks: Array.from({ length: 10_000 }, (_, index) => workTask(`T${index}`, DAY * 500)), dependencies: [] })
    const count = () => timeline().querySelectorAll('[data-bar]').length
    expect(count()).toBeLessThan(40)
    for (const row of [2500, 9990]) {
      scroller().scrollTop = 36 * row
      fireEvent.scroll(scroller())
      expect(barOf(`T${row}`)).toBeDefined()
      expect(count()).toBeLessThan(45)
    }
    // Bars of nearly two years are cut off near the pane.
    expect(widthOf('T9990')).toBeLessThan(5000)
  })
})

describe('selection and focus', () => {
  it('shares the selection with the grid', async () => {
    const { user } = renderChart()
    await user.click(barOf('Clear'))
    expect(rowOf('Clear').getAttribute('aria-selected')).toBe('true')
    await user.keyboard('{Control>}')
    await user.click(barOf('Walls'))
    await user.keyboard('{/Control}')
    expect(screen.getAllByRole('row', { selected: true })).toHaveLength(2)
    await user.keyboard(' ')
    expect(barOf('Walls').getAttribute('aria-pressed')).toBe('false')
  })

  it('has one tab stop, and moves between bars with the arrow keys', async () => {
    const { user } = renderChart()
    expect([tab('Site'), tab('Survey')]).toEqual([0, -1])
    act(() => barOf('Site').focus())
    await user.keyboard('{ArrowUp}{ArrowDown}{ArrowDown}{Enter}')
    expect(document.activeElement).toBe(barOf('Clear'))
    expect([tab('Site'), tab('Clear')]).toEqual([-1, 0])
    expect(rowOf('Clear').getAttribute('aria-selected')).toBe('true')
  })

  it('scrolls to a bar that gets the focus, and keeps the focus when the bar goes away', async () => {
    const { user, receive } = renderChart({}, {
      tasks: [workTask('A', DAY), workTask('Late', DAY, constrained('startNoEarlierThan', '2027-03-01T09:00:00Z'))],
      dependencies: [],
    })
    act(() => barOf('A').focus())
    await user.keyboard('{ArrowDown}')
    expect(startOf('Late')).toBeGreaterThan(0)
    expect(startOf('Late')).toBeLessThan(PANE)
    receive({ tasks: [workTask('A', DAY)], dependencies: [] })
    expect(document.activeElement).toBe(barOf('A'))
  })
})

describe('tooltip', () => {
  it('opens for the pointer and the focus, and closes with Escape', async () => {
    const { user } = renderChart()
    await user.hover(barOf('Party'))
    const text = plain(screen.getByRole('tooltip').textContent)
    expect(text).toMatch('Party')
    expect(text).toMatch('Can slip 5d')
    await user.hover(screen.getByRole('tooltip'))
    expect(screen.getByRole('tooltip')).toBeDefined()
    await user.unhover(screen.getByRole('tooltip'))
    await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())
    act(() => barOf('Done').focus())
    expect(screen.getByRole('tooltip').textContent).toMatch('Not complete')
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('tooltip')).toBeNull()
  })

  it('can have content of the application', async () => {
    const { user } = renderChart({ renderTooltip: ({ task }) => <b>About {task.name}</b> })
    await user.hover(barOf('Party'))
    expect(screen.getByRole('tooltip').textContent).toBe('About Party')
  })
})

describe('scrolling', () => {
  it('moves the bars with the scrollbar, and marks tasks that are out of view', async () => {
    const { user } = renderChart({}, {
      tasks: [workTask('A', DAY), workTask('Late', DAY, constrained('startNoEarlierThan', '2027-03-01T09:00:00Z'))],
      dependencies: [],
    })
    const before = startOf('A')
    scrollBy(20)
    expect(startOf('A')).toBeCloseTo(before - 20)
    expect(screen.queryByRole('button', { name: /Show A/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show Late, which is later' }))
    expect(startOf('Late')).toBeCloseTo((PANE - widthOf('Late')) / 2)
    expect(screen.queryByRole('button', { name: /Show Late/ })).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Show A, which is earlier' }))
    expect(startOf('A')).toBeGreaterThan(0)
  })

  it('keeps the visible dates when a task moves the start of the timeline', () => {
    const { receive } = renderChart()
    scrollBy(40)
    const before = startOf('Walls')
    receive({ ...plan, tasks: [...plan.tasks, workTask('Early', DAY, manual('2025-06-02T09:00:00Z'))] })
    expect(startOf('Walls')).toBeCloseTo(before)
  })

  it('scrolls sideways with the wheel', () => {
    renderChart()
    const before = scrollbar().scrollLeft
    expect(wheel({ deltaX: 30, deltaY: 2 })).toBe(true)
    expect(scrollbar().scrollLeft).toBe(before + 30)
    expect(wheel({ deltaY: 30 })).toBe(false)
  })
})

describe('zoom', () => {
  it('keeps the date under the pointer in place', () => {
    const onZoomChange = vi.fn<(zoom: ZoomLevel) => void>()
    renderChart({ onZoomChange })
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, PANE, 600))
    const walls = startOf('Walls')
    for (const [deltaY, zoom] of [[-60, 'hour'], [60, 'day'], [60, 'week'], [60, 'month'], [60, 'quarter']] as const) {
      expect(wheel({ deltaY, ctrlKey: true, clientX: 100 + walls })).toBe(true)
      expect(onZoomChange).toHaveBeenLastCalledWith(zoom)
      expect(startOf('Walls')).toBeCloseTo(walls, 0)
    }
    wheel({ deltaY: 60, metaKey: true, clientX: 100 })
    expect(onZoomChange).toHaveBeenCalledTimes(5)
  })

  it('adds up the small steps of a pinch', () => {
    const onZoomChange = vi.fn<(zoom: ZoomLevel) => void>()
    renderChart({ onZoomChange })
    for (let step = 0; step < 4; step += 1) wheel({ deltaY: 12, ctrlKey: true })
    expect(onZoomChange).not.toHaveBeenCalled()
    wheel({ deltaY: 12, ctrlKey: true })
    expect(onZoomChange).toHaveBeenCalledExactlyOnceWith('week')
  })

  it('keeps the centre in place from the toolbar', async () => {
    const { user } = renderChart()
    const fromCentre = startOf('Walls') - PANE / 2
    await user.click(button('Zoom out'))
    expect(startOf('Walls') - PANE / 2).toBeCloseTo(fromCentre * (12 / 40), 1)
    expect(status()).toBe('Zoom: week.')
    await user.click(button('Zoom in'))
    expect(startOf('Walls') - PANE / 2).toBeCloseTo(fromCentre, 1)
    await user.click(button('Zoom in'))
    expect(button('Zoom in').getAttribute('aria-disabled')).toBe('true')
  })

  it('belongs to the application when it sets it', async () => {
    const onZoomChange = vi.fn<(zoom: ZoomLevel) => void>()
    const { user, rerender } = renderChart({ zoom: 'week', onZoomChange })
    const width = widthOf('Walls')
    await user.click(button('Zoom out'))
    expect(onZoomChange).toHaveBeenCalledWith('month')
    expect(widthOf('Walls')).toBe(width)
    rerender({ zoom: 'day' })
    expect(widthOf('Walls')).toBeCloseTo(width * (40 / 12))
  })

  it('starts at a default', () => {
    renderChart({ defaultZoom: 'hour' })
    expect(widthOf('Survey')).toBeCloseTo(8 * 48)
  })
})

describe('the ref', () => {
  it('scrolls to a task inside closed summaries', () => {
    const { ref } = renderChart({ defaultExpandedIds: [] }, {
      tasks: [
        ...Array.from({ length: 100 }, (_, index) => workTask(`T${index}`, DAY)),
        summary('Outer'),
        summary('Inner', 'Outer'),
        workTask('Deep', DAY, { parentId: 'Inner', ...constrained('startNoEarlierThan', '2028-03-01T09:00:00Z') }),
      ],
      dependencies: [],
    })
    expect(findBar('Deep')).toBeNull()
    act(() => ref.current?.scrollToTask('Deep'))
    fireEvent.scroll(scroller())
    expect(outline()).toMatch(/Outer \.Inner \.\.Deep$/)
    expect(startOf('Deep')).toBeCloseTo((PANE - widthOf('Deep')) / 2)
    act(() => ref.current?.scrollToTask('gone'))
  })

  it('scrolls to any date', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const { ref } = renderChart()
    const major = () => within(timeline()).queryAllByText(/^[A-Z]\w+ 20\d\d$/).map((cell) => cell.textContent)
    act(() => ref.current?.scrollToDate('2031-07-15T00:00:00Z'))
    expect(major()).toContain('July 2031')
    act(() => ref.current?.scrollToDate('next week'))
    expect(warn.mock.calls[0]?.[0]).toMatch('"next week"')
    expect(major()).toContain('July 2031')
  })

  it('fits all tasks', () => {
    const { ref, receive } = renderChart()
    act(() => ref.current?.zoomToFit())
    expect(startOf('Site')).toBeCloseTo((PANE - (7 * 40 + 40 / 3)) / 2)
    receive({ tasks: [workTask('Long', DAY * 100)], dependencies: [] })
    act(() => ref.current?.zoomToFit())
    expect(startOf('Long')).toBeGreaterThanOrEqual(32)
    expect(startOf('Long') + widthOf('Long')).toBeLessThanOrEqual(PANE - 32)
    expect(widthOf('Long')).toBeGreaterThan(PANE / 4)
  })
})

describe('the background', () => {
  it('shows today, and moves the line as time passes', () => {
    vi.useFakeTimers({ now: new Date('2026-03-04T12:00:00Z') })
    try {
      const { rerender } = renderChart()
      const today = () => screen.queryByRole('img', { name: 'Today' })
      const before = px(today()?.style.insetInlineStart)
      act(() => vi.advanceTimersByTime(6 * 3_600_000))
      expect(px(today()?.style.insetInlineStart)).toBeCloseTo(before + 10)
      rerender({ showToday: false })
      expect(today()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  it('goes to today from the toolbar', async () => {
    const { user } = renderChart()
    await user.click(button('Today'))
    expect(screen.getByRole('img', { name: 'Today' })).toBeDefined()
  })

  it('shades time without work, unless the calendar is broken', () => {
    const { rerender } = renderChart()
    const shades = () => timeline().querySelectorAll('[data-shade]').length
    expect(shades()).toBeGreaterThan(5)
    rerender({ zoom: 'quarter' })
    expect(shades()).toBe(0)
    rerender({ calendar: officeCalendar({ timeZone: 'Nowhere' }) })
    expect(shades()).toBe(0)
  })
})
