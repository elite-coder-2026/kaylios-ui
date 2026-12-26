import { OffsetTree } from './offsetTree'
import type { RowKey, ScrollAlign, VisibleRange } from './VirtualList.types'

/** Row ids and offsets for one version of the items. */
export interface ListLayout {
  /** Keys as strings. Repeats get a suffix, so every id is unique. */
  ids: readonly string[]
  indexById: ReadonlyMap<string, number>
  tree: OffsetTree
  duplicateKeys: readonly string[]
}

export const createLayout = <T>(
  items: readonly T[],
  getKey: (item: T, index: number) => RowKey,
  estimate: (item: T, index: number) => number,
  measured: ReadonlyMap<string, number>,
): ListLayout => {
  const indexById = new Map<string, number>()
  const duplicates = new Set<string>()
  const heights = new Float64Array(items.length)
  const ids = items.map((item, index) => {
    const key = String(getKey(item, index))
    let id = key
    for (let copy = 2; indexById.has(id); copy += 1) {
      duplicates.add(key)
      id = `${key} (copy ${copy})`
    }
    indexById.set(id, index)
    const height = measured.get(id) ?? estimate(item, index)
    // Without a positive estimate, every unmeasured row would count as visible at once.
    heights[index] = measured.has(id) || height > 0 ? height : 1
    return id
  })
  return { ids, indexById, tree: new OffsetTree(heights), duplicateKeys: [...duplicates] }
}

/**
 * The scroll position that keeps the first visible row in place after the items change. If that row
 * was removed, the nearest surviving row after it is used, then the nearest before it.
 */
export const anchoredScrollTop = (previous: ListLayout, next: ListLayout, scrollTop: number): number => {
  const first = previous.tree.findIndex(scrollTop)
  const positionFor = (index: number): number | null => {
    const id = previous.ids[index]
    const target = id === undefined ? undefined : next.indexById.get(id)
    if (target === undefined) return null
    return next.tree.offsetOf(target) + scrollTop - previous.tree.offsetOf(index)
  }
  for (let index = first; index < previous.ids.length; index += 1) {
    const position = positionFor(index)
    if (position !== null) return position
  }
  for (let index = first - 1; index >= 0; index -= 1) {
    const position = positionFor(index)
    if (position !== null) return position
  }
  return scrollTop
}

/** First and last row in view, inclusive, or null for an empty list. */
export const visibleRange = (
  tree: OffsetTree,
  scrollTop: number,
  viewportHeight: number,
): VisibleRange | null => {
  if (tree.size === 0) return null
  const start = tree.findIndex(scrollTop)
  // A row that only touches the bottom edge is not visible.
  return { start, end: Math.max(start, tree.findIndex(scrollTop + viewportHeight - 0.01)) }
}

/** Turns `auto` into the nearest edge, or null when the row is already fully visible. */
export const resolveAlign = (
  tree: OffsetTree,
  index: number,
  align: ScrollAlign,
  scrollTop: number,
  viewportHeight: number,
): Exclude<ScrollAlign, 'auto'> | null => {
  if (align !== 'auto') return align
  const top = tree.offsetOf(index)
  const height = tree.heightOf(index)
  if (top >= scrollTop && top + height <= scrollTop + viewportHeight) return null
  return top < scrollTop || height > viewportHeight ? 'start' : 'end'
}

export const alignedScrollTop = (
  tree: OffsetTree,
  index: number,
  align: Exclude<ScrollAlign, 'auto'>,
  viewportHeight: number,
): number => {
  const top = tree.offsetOf(index)
  const space = viewportHeight - tree.heightOf(index)
  if (align === 'start') return top
  return align === 'end' ? top - space : top - space / 2
}
