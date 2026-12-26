import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { flushSync } from 'react-dom'
import {
  alignedScrollTop,
  anchoredScrollTop,
  createLayout,
  resolveAlign,
  visibleRange,
} from './listLayout'
import type { ListLayout } from './listLayout'
import type { ScrollAlign, VirtualListProps, VisibleRange } from './VirtualList.types'

const MAX_SCROLL_PASSES = 10
const BOTTOM_TOLERANCE = 2
const DEFAULT_VIEWPORT_HEIGHT = 600
const CACHE_SLACK = 1000

interface ScrollTarget {
  id: string
  align: Exclude<ScrollAlign, 'auto'>
  passes: number
}

type Args<T> = Pick<VirtualListProps<T>, 'items' | 'getKey' | 'estimateHeight' | 'height'> & {
  overscan: number
  stickToBottom: boolean
  /** Changes when something below the rows changes size. */
  footerState: string
  viewportRef: RefObject<HTMLDivElement | null>
  footerRef: RefObject<HTMLDivElement | null>
}

interface Virtualizer {
  layout: ListLayout
  /** Rendered rows including overscan, or null for an empty list. */
  range: VisibleRange | null
  observeRow: (element: HTMLElement) => () => void
  handleScroll: () => void
  /** Hands control back to the user during a multi-pass scroll. */
  cancelScroll: () => void
  scrollToIndex: (index: number, align: ScrollAlign) => void
  getVisibleRange: () => VisibleRange | null
  distanceToEnd: () => number
}

const sizeOf = (entry: ResizeObserverEntry): { width: number; height: number } => {
  const box = entry.borderBoxSize[0]
  return box ? { width: box.inlineSize, height: box.blockSize } : entry.contentRect
}

export const useVirtualizer = <T>({
  items,
  getKey,
  estimateHeight,
  height,
  overscan,
  stickToBottom,
  footerState,
  viewportRef,
  footerRef,
}: Args<T>): Virtualizer => {
  const [measured] = useState(() => new Map<string, number>())
  const layout = useMemo(
    () =>
      createLayout(
        items,
        getKey,
        typeof estimateHeight === 'number' ? () => estimateHeight : estimateHeight,
        measured,
      ),
    // Inline getKey and estimateHeight change every render, and must not rebuild 100,000 rows.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
    [items, measured],
  )

  const layoutRef = useRef(layout)
  const scrollTopRef = useRef(0)
  const viewportHeightRef = useRef(typeof height === 'number' ? height : DEFAULT_VIEWPORT_HEIGHT)
  const atBottomRef = useRef(true)
  const targetRef = useRef<ScrollTarget | null>(null)
  const observerRef = useRef<ResizeObserver | null>(null)
  const optionsRef = useRef({ overscan, stickToBottom })

  // The tree is mutated by measurements, so a new object here also means "render again".
  const [view, setView] = useState(() => ({
    range: visibleRange(layout.tree, 0, typeof height === 'number' ? height : DEFAULT_VIEWPORT_HEIGHT),
  }))

  const maxScrollTop = useCallback(
    () =>
      Math.max(
        0,
        layoutRef.current.tree.total + (footerRef.current?.offsetHeight ?? 0) - viewportHeightRef.current,
      ),
    [footerRef],
  )

  const getVisibleRange = useCallback(
    () => visibleRange(layoutRef.current.tree, scrollTopRef.current, viewportHeightRef.current),
    [],
  )

  const refresh = useCallback(
    (force: boolean) => {
      const range = getVisibleRange()
      setView((current) =>
        !force && current.range?.start === range?.start && current.range?.end === range?.end
          ? current
          : { range },
      )
    },
    [getVisibleRange],
  )

  const recordScroll = useCallback(
    (scrollTop: number) => {
      scrollTopRef.current = scrollTop
      atBottomRef.current = maxScrollTop() - scrollTop <= BOTTOM_TOLERANCE
    },
    [maxScrollTop],
  )

  const setScrollTop = useCallback(
    (requested: number) => {
      const viewport = viewportRef.current
      if (!viewport) return
      const next = Math.max(0, Math.min(requested, maxScrollTop()))
      if (Math.abs(viewport.scrollTop - next) > 0.5) viewport.scrollTop = next
      recordScroll(viewport.scrollTop)
    },
    [viewportRef, maxScrollTop, recordScroll],
  )

  /** Moves toward the scroll target. Ends once the rows in view are measured, or after a limit. */
  const advanceTarget = useCallback(() => {
    const target = targetRef.current
    if (!target) return
    const { tree, indexById, ids } = layoutRef.current
    const index = indexById.get(target.id)
    if (index === undefined) {
      targetRef.current = null
      return
    }
    setScrollTop(alignedScrollTop(tree, index, target.align, viewportHeightRef.current))
    target.passes += 1
    const range = getVisibleRange()
    const settled = range !== null && ids.slice(range.start, range.end + 1).every((id) => measured.has(id))
    if (settled || target.passes >= MAX_SCROLL_PASSES) targetRef.current = null
  }, [getVisibleRange, measured, setScrollTop])

  const handleResize = useCallback(
    (entries: readonly ResizeObserverEntry[]) => {
      const { tree, ids } = layoutRef.current
      const wasAtBottom = atBottomRef.current
      const anchor = tree.findIndex(scrollTopRef.current)
      const anchorOffset = tree.offsetOf(anchor)
      let changed = false
      for (const entry of entries) {
        const size = sizeOf(entry)
        // Nothing has a width while an ancestor is display: none, so there is nothing to learn.
        if (size.width === 0 && size.height === 0) continue
        if (entry.target === viewportRef.current) {
          const viewportHeight = entry.target.clientHeight || size.height
          changed ||= viewportHeight !== viewportHeightRef.current
          viewportHeightRef.current = viewportHeight
          continue
        }
        const index = entry.target instanceof HTMLElement ? Number(entry.target.dataset.index) : -1
        const id = ids[index]
        if (id === undefined) continue
        measured.set(id, size.height)
        if (tree.heightOf(index) !== size.height) {
          tree.setHeight(index, size.height)
          changed = true
        }
      }
      if (changed) {
        // The new total must reach the DOM before scrolling, or the browser clamps to the old one.
        flushSync(() => refresh(true))
        if (!targetRef.current) {
          if (optionsRef.current.stickToBottom && wasAtBottom) setScrollTop(maxScrollTop())
          else setScrollTop(scrollTopRef.current + tree.offsetOf(anchor) - anchorOffset)
        }
      }
      advanceTarget()
      flushSync(() => refresh(false))
    },
    [advanceTarget, maxScrollTop, measured, refresh, setScrollTop, viewportRef],
  )

  const observe = useCallback(
    (element: HTMLElement) => {
      // One observer for the list. Rows attach before their parent, so it is created on demand.
      observerRef.current ??= new ResizeObserver(handleResize)
      observerRef.current.observe(element, { box: 'border-box' })
      return () => observerRef.current?.unobserve(element)
    },
    [handleResize],
  )

  useLayoutEffect(() => {
    optionsRef.current = { overscan, stickToBottom }
  }, [overscan, stickToBottom])

  useLayoutEffect(() => {
    const viewport = viewportRef.current
    if (!viewport) return
    const stopObserving = observe(viewport)
    if (optionsRef.current.stickToBottom) setScrollTop(maxScrollTop())
    refresh(false)
    return () => {
      stopObserving()
      observerRef.current?.disconnect()
      observerRef.current = null
    }
  }, [maxScrollTop, observe, refresh, setScrollTop, viewportRef])

  useLayoutEffect(() => {
    const previous = layoutRef.current
    const wasAtBottom = atBottomRef.current
    layoutRef.current = layout
    if (targetRef.current) advanceTarget()
    else if (stickToBottom && wasAtBottom) setScrollTop(maxScrollTop())
    else if (previous !== layout) setScrollTop(anchoredScrollTop(previous, layout, scrollTopRef.current))
    refresh(previous !== layout)

    if (measured.size > layout.ids.length + CACHE_SLACK) {
      for (const id of measured.keys()) if (!layout.indexById.has(id)) measured.delete(id)
    }
  }, [layout, footerState, stickToBottom, advanceTarget, maxScrollTop, measured, refresh, setScrollTop])

  useEffect(() => {
    if (!import.meta.env.DEV || layout.duplicateKeys.length === 0) return
    const shown = layout.duplicateKeys.slice(0, 5).map((key) => JSON.stringify(key)).join(', ')
    console.warn(`VirtualList: getKey returned duplicate keys: ${shown}`)
  }, [layout])

  const handleScroll = useCallback(() => {
    if (!viewportRef.current) return
    recordScroll(viewportRef.current.scrollTop)
    refresh(false)
  }, [recordScroll, refresh, viewportRef])

  const cancelScroll = useCallback(() => {
    targetRef.current = null
  }, [])

  const scrollToIndex = useCallback(
    (requested: number, align: ScrollAlign) => {
      const { ids, tree } = layoutRef.current
      if (ids.length === 0 || Number.isNaN(requested)) return
      const index = Math.max(0, Math.min(Math.trunc(requested), ids.length - 1))
      const id = ids[index]
      const resolved = resolveAlign(tree, index, align, scrollTopRef.current, viewportHeightRef.current)
      targetRef.current = null
      if (id === undefined || resolved === null) return
      targetRef.current = { id, align: resolved, passes: 0 }
      advanceTarget()
      refresh(false)
    },
    [advanceTarget, refresh],
  )

  const distanceToEnd = useCallback(
    () => layoutRef.current.tree.total - scrollTopRef.current - viewportHeightRef.current,
    [],
  )

  const last = layout.ids.length - 1
  const range =
    view.range && last >= 0
      ? {
          start: Math.max(0, Math.min(view.range.start, last) - overscan),
          end: Math.min(last, view.range.end + overscan),
        }
      : null

  return {
    layout,
    range,
    observeRow: observe,
    handleScroll,
    cancelScroll,
    scrollToIndex,
    getVisibleRange,
    distanceToEnd,
  }
}
