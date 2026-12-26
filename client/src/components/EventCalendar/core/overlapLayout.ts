import { spansOverlap } from './ranges'
import type { Span } from './ranges'

export interface OverlapOptions {
  /** The shortest length that is still readable, in the unit of the spans. Must be positive. */
  minLength: number
  /** The end of the day. Short events near it grow upward instead of past it. */
  limit: number
}

export interface PlacedSpan<T> {
  item: T
  /** The visual extent, which is longer than the real one for very short events. */
  start: number
  end: number
  /** The first column, from 0. */
  column: number
  /** How many columns the event covers. */
  columnSpan: number
  /** How many columns its group is divided into. */
  columnCount: number
}

type Positioned<T> = Pick<PlacedSpan<T>, 'item' | 'start' | 'end'>

const visualExtent = <T extends Span<number>>(
  item: T,
  { minLength, limit }: OverlapOptions,
): Positioned<T> => {
  if (item.end - item.start >= minLength) return { item, start: item.start, end: item.end }
  const start = Math.max(0, Math.min(item.start, limit - minLength))
  return { item, start, end: start + minLength }
}

const placeGroup = <T>(group: readonly Positioned<T>[]): PlacedSpan<T>[] => {
  const columns: Positioned<T>[][] = []
  const placed = group.map((entry) => {
    // Entries arrive by start, so a column is free once its last entry has ended.
    const free = columns.findIndex((column) => (column.at(-1)?.end ?? 0) <= entry.start)
    const column = free === -1 ? columns.length : free
    if (free === -1) columns.push([entry])
    else columns[free]?.push(entry)
    return { entry, column }
  })
  return placed.map(({ entry, column }) => {
    const blocked = columns.findIndex(
      (others, index) => index > column && others.some((other) => spansOverlap(entry, other)),
    )
    return {
      ...entry,
      column,
      columnSpan: (blocked === -1 ? columns.length : blocked) - column,
      columnCount: columns.length,
    }
  })
}

/**
 * Places the events of one day side by side wherever they would cover each other. Returns them by
 * start, with the longest first among equal starts, and otherwise in their original order.
 */
export const layoutOverlaps = <T extends Span<number>>(
  items: readonly T[],
  options: OverlapOptions,
): PlacedSpan<T>[] => {
  const entries = items
    .map((item) => visualExtent(item, options))
    .sort((a, b) => a.start - b.start || b.end - a.end)

  const groups: Positioned<T>[][] = []
  let groupEnd = Number.NEGATIVE_INFINITY
  for (const entry of entries) {
    const group = groups.at(-1)
    if (group && entry.start < groupEnd) group.push(entry)
    else groups.push([entry])
    groupEnd = Math.max(groupEnd, entry.end)
  }
  return groups.flatMap(placeGroup)
}
