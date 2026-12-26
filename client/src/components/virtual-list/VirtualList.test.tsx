import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef, StrictMode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { OffsetTree } from './offsetTree'
import { VirtualList } from './VirtualList'
import type { VirtualListHandle, VirtualListProps } from './VirtualList.types'

interface Item {
  id: string
}

/** Real heights by row id. Anything missing is 50px, while the estimate is 40px. */
let heights: Map<string, number>
let observers: MockObserver[]

const sizeOf = (element: Element) => {
  const id = element instanceof HTMLElement ? element.dataset.rowId : undefined
  return id === undefined ? 400 : (heights.get(id) ?? 50)
}

class MockObserver implements ResizeObserver {
  readonly seen = new Map<Element, number | null>()
  private readonly callback: ResizeObserverCallback
  constructor(callback: ResizeObserverCallback) {
    this.callback = callback
    observers.push(this)
  }
  observe(element: Element) {
    this.seen.set(element, null)
  }
  unobserve(element: Element) {
    this.seen.delete(element)
  }
  disconnect() {
    this.seen.clear()
  }
  /** Reports changed sizes, like a browser does each frame. Returns whether there were any. */
  deliver(): boolean {
    const entries: ResizeObserverEntry[] = []
    for (const [target, previous] of this.seen) {
      const height = sizeOf(target)
      if (height === previous) continue
      this.seen.set(target, height)
      const box = [{ blockSize: height, inlineSize: 300 }]
      entries.push({
        target,
        contentRect: new DOMRect(0, 0, 300, height),
        borderBoxSize: box,
        contentBoxSize: box,
        devicePixelContentBoxSize: box,
      })
    }
    if (entries.length > 0) this.callback(entries, this)
    return entries.length > 0
  }
}

const settle = () =>
  act(() => {
    for (let frame = 0; frame < 30; frame += 1) {
      if (!observers.map((observer) => observer.deliver()).some(Boolean)) return
    }
    throw new Error('Measurements never settled')
  })

const make = (count: number, prefix = 'r'): Item[] =>
  Array.from({ length: count }, (_, index) => ({ id: `${prefix}${index}` }))

const view = (props: Partial<VirtualListProps<Item>> & { items: readonly Item[] }) => (
  <VirtualList
    label="Log"
    height={400}
    estimateHeight={40}
    getKey={(item) => item.id}
    renderItem={(item) => <button type="button">{item.id}</button>}
    {...props}
  />
)

const viewport = (): HTMLElement => {
  const element = screen.getByRole('feed').parentElement
  if (!element) throw new Error('No viewport')
  return element
}
const rows = () => screen.queryAllByRole('article')
const row = (id: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(`[data-row-id="${id}"]`)
  if (!element) throw new Error(`${id} is not mounted`)
  return element
}
const scrollTo = (top: number) => {
  viewport().scrollTop = top
  fireEvent.scroll(viewport())
  settle()
}

/** Where a row appears relative to the top of the viewport, worked out from the rendered DOM. */
const screenTop = (id: string): number => {
  const block = row(id).parentElement
  let top = Number.parseFloat(block?.style.top ?? '0')
  for (const sibling of block?.children ?? []) {
    if (sibling === row(id)) break
    if (sibling instanceof HTMLElement && sibling.style.position !== 'absolute') top += sizeOf(sibling)
  }
  return top - viewport().scrollTop
}

beforeEach(() => {
  heights = new Map()
  observers = []
  vi.stubGlobal('ResizeObserver', MockObserver)
  return () => vi.unstubAllGlobals()
})

describe('OffsetTree', () => {
  it('matches a naive implementation on random input', () => {
    let seed = 42
    const random = (limit: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648
      return Math.floor((seed / 2147483648) * limit)
    }
    for (let round = 0; round < 60; round += 1) {
      // Zero heights are common here on purpose.
      const naive = Array.from({ length: random(70) }, () => (random(4) === 0 ? 0 : random(90)))
      const tree = new OffsetTree(Float64Array.from(naive))
      for (let step = 0; step < 40; step += 1) {
        if (naive.length > 0) {
          const index = random(naive.length)
          naive[index] = random(3) === 0 ? 0 : random(90)
          tree.setHeight(index, naive[index])
        }
        const before = random(naive.length + 1)
        expect(tree.offsetOf(before)).toBe(naive.slice(0, before).reduce((sum, h) => sum + h, 0))
        const total = naive.reduce((sum, h) => sum + h, 0)
        expect(tree.total).toBe(total)
        const offset = random(total + 20) - 10
        let end = 0
        const found = naive.findIndex((h) => (end += h) > offset)
        expect(tree.findIndex(offset)).toBe(found === -1 ? Math.max(0, naive.length - 1) : found)
      }
    }
  })
})

describe('rendering', () => {
  it('keeps the mounted row count bounded with 100,000 items and one observer', () => {
    render(view({ items: make(100_000) }))
    settle()
    for (const top of [0, 1_000_000, 3_999_000]) {
      scrollTo(top)
      expect(rows().length).toBeGreaterThan(7)
      expect(rows().length).toBeLessThan(25)
    }
    expect(observers).toHaveLength(1)
  })

  it('handles zero, one and few items', () => {
    const { rerender } = render(view({ items: [], emptyState: 'Nothing here' }))
    expect(screen.getByText('Nothing here')).toBeTruthy()
    rerender(view({ items: make(1) }))
    settle()
    expect(rows()).toHaveLength(1)
    rerender(view({ items: make(3) }))
    settle()
    expect(rows()).toHaveLength(3)
    expect(viewport().scrollTop).toBe(0)
  })

  it('handles zero-height rows', () => {
    const items = make(100)
    for (const { id } of items.slice(0, 5)) heights.set(id, 0)
    const ref = createRef<VirtualListHandle>()
    render(view({ items, ref }))
    settle()
    expect(ref.current?.getVisibleRange()).toEqual({ start: 5, end: 12 })
  })

  it('warns about duplicate keys and still renders every row', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})
    const error = vi.spyOn(console, 'error')
    render(view({ items: [{ id: 'a' }, { id: 'a' }, { id: 'b' }] }))
    settle()
    expect(rows()).toHaveLength(3)
    expect(warn).toHaveBeenCalledExactlyOnceWith('VirtualList: getKey returned duplicate keys: "a"')
    expect(error).not.toHaveBeenCalled()
  })

  it('exposes feed semantics', () => {
    const { rerender } = render(view({ items: make(50), hasMore: true, isLoadingMore: true }))
    expect(screen.getByRole('feed', { name: 'Log' }).getAttribute('aria-busy')).toBe('true')
    expect([row('r1').getAttribute('aria-posinset'), row('r1').getAttribute('aria-setsize')]).toEqual(['2', '-1'])
    rerender(view({ items: make(50), hasMore: false }))
    expect(row('r1').getAttribute('aria-setsize')).toBe('50')
  })
})

describe('scroll position', () => {
  it('holds after a prepend, scrolled or at the top', () => {
    const items = make(1000)
    const { rerender } = render(view({ items }))
    settle()
    scrollTo(4010)
    const id = rows().find((element) => screenTop(element.dataset.rowId ?? '') >= 0)?.dataset.rowId ?? ''
    const before = screenTop(id)
    const more = [...make(30, 'new'), ...items]
    rerender(view({ items: more }))
    settle()
    expect(screenTop(id)).toBeCloseTo(before)
    scrollTo(0)
    rerender(view({ items: [...make(5, 'newer'), ...more] }))
    settle()
    expect(screenTop('new0')).toBeCloseTo(0)
  })

  it('holds when a row above the viewport changes height', () => {
    render(view({ items: make(1000) }))
    settle()
    scrollTo(4010)
    const [above] = rows()
    const last = rows().at(-1)?.dataset.rowId ?? ''
    const before = screenTop(last)
    const top = viewport().scrollTop
    heights.set(above?.dataset.rowId ?? '', 170)
    settle()
    expect(viewport().scrollTop).toBe(top + 120)
    expect(screenTop(last)).toBeCloseTo(before)
  })

  it('stays in bounds when items are removed near the end', () => {
    const items = make(200)
    const ref = createRef<VirtualListHandle>()
    const { rerender } = render(view({ items, ref }))
    settle()
    act(() => ref.current?.scrollToIndex(199, { align: 'end' }))
    settle()
    rerender(view({ items: items.slice(0, 100), ref }))
    settle()
    // Rows still fill the viewport, with no blank space past the last one.
    expect(screenTop('r99') + 50).toBeGreaterThanOrEqual(400)
    expect(ref.current?.getVisibleRange()?.end).toBeGreaterThan(90)
    rerender(view({ items: items.slice(0, 2), ref }))
    settle()
    expect(viewport().scrollTop).toBe(0)
  })

  it('follows new items only from the bottom', () => {
    const items = make(100)
    const { rerender } = render(view({ items, stickToBottom: true }))
    settle()
    expect(screenTop('r99')).toBeCloseTo(350)
    rerender(view({ items: make(101), stickToBottom: true }))
    settle()
    expect(screenTop('r100')).toBeCloseTo(350)
    scrollTo(1000)
    const top = viewport().scrollTop
    rerender(view({ items: make(102), stickToBottom: true }))
    settle()
    expect(viewport().scrollTop).toBe(top)
  })
})

describe('scrolling to a row', () => {
  it.each([
    ['start', 0],
    ['center', 175],
    ['end', 350],
    ['auto', 350],
  ] as const)('lands on an unmeasured row with align %s', (align, expected) => {
    const items = make(5000)
    items.forEach(({ id }, index) => heights.set(id, 20 + ((index * 37) % 160)))
    heights.set('r3000', 50)
    const ref = createRef<VirtualListHandle>()
    render(<StrictMode>{view({ items, ref })}</StrictMode>)
    settle()
    act(() => ref.current?.scrollToKey('r3000', { align }))
    settle()
    expect(screenTop('r3000')).toBeCloseTo(expected)
    const top = viewport().scrollTop
    act(() => ref.current?.scrollToIndex(3000))
    expect(viewport().scrollTop).toBe(top)
  })
})

describe('onEndReached', () => {
  it('fires once per item count, and not while loading, failed or finished', () => {
    const onEndReached = vi.fn()
    const props = { onEndReached, hasMore: true }
    const { rerender } = render(<StrictMode>{view({ items: make(100), ...props })}</StrictMode>)
    settle()
    expect(onEndReached).not.toHaveBeenCalled()
    const update = (extra: Partial<VirtualListProps<Item>> & { items: readonly Item[] }) => {
      rerender(<StrictMode>{view({ ...props, ...extra })}</StrictMode>)
      settle()
      scrollTo(1_000_000)
    }
    update({ items: make(100), isLoadingMore: true })
    update({ items: make(100), error: 'Offline' })
    update({ items: make(100), hasMore: false })
    expect(onEndReached).not.toHaveBeenCalled()
    update({ items: make(100) })
    update({ items: make(100) })
    expect(onEndReached).toHaveBeenCalledTimes(1)
    update({ items: make(120) })
    expect(onEndReached).toHaveBeenCalledTimes(2)
  })

  it('shows the error with a working Retry button', async () => {
    const onRetry = vi.fn()
    render(view({ items: make(3), error: 'Offline', onRetry }))
    expect(screen.getByRole('alert').textContent).toContain('Offline')
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }))
    expect(onRetry).toHaveBeenCalledOnce()
  })
})

describe('focus', () => {
  it('keeps a focused row mounted while it is out of range', () => {
    render(view({ items: make(1000) }))
    settle()
    const button = screen.getByRole('button', { name: 'r2' })
    act(() => button.focus())
    scrollTo(20_000)
    expect(document.activeElement).toBe(button)
    act(() => button.blur())
    expect(document.querySelector('[data-row-id="r2"]')).toBeNull()
  })

  it('moves between articles with Page Down and Page Up', async () => {
    const user = userEvent.setup()
    render(view({ items: make(100), overscan: 0 }))
    settle()
    act(() => row('r0').focus())
    for (let press = 0; press < 12; press += 1) {
      await user.keyboard('{PageDown}')
      settle()
    }
    expect(document.activeElement).toBe(row('r12'))
    expect(screenTop('r12')).toBeCloseTo(350)
    await user.keyboard('{PageUp}')
    expect(document.activeElement).toBe(row('r11'))
  })
})
