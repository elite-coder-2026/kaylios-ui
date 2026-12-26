import type { ReactNode, Ref } from 'react'

export type RowKey = string | number
export type ScrollAlign = 'start' | 'center' | 'end' | 'auto'

export interface ScrollOptions {
  /** Default `auto`: scroll only if needed, and only as far as needed. */
  align?: ScrollAlign
}

/** Row indexes, both inclusive. */
export interface VisibleRange {
  start: number
  end: number
}

export interface VirtualListHandle {
  scrollToIndex: (index: number, options?: ScrollOptions) => void
  /** Does nothing when no item has the key. */
  scrollToKey: (key: RowKey, options?: ScrollOptions) => void
  /** Rows in view without overscan, or null when the list is empty. */
  getVisibleRange: () => VisibleRange | null
}

export interface VirtualListProps<T> {
  items: readonly T[]
  /** Must be unique and stable. Measured heights are cached under it. */
  getKey: (item: T, index: number) => RowKey
  renderItem: (item: T, index: number) => ReactNode
  /** Used until a row has been measured. */
  estimateHeight: number | ((item: T, index: number) => number)
  /** Viewport height in pixels, or any CSS length. */
  height: number | string
  /** Accessible name of the feed. */
  label: string
  overscan?: number
  /** Called at most once per item count. */
  onEndReached?: () => void
  /** Distance from the end, in pixels, that counts as reaching it. Default 200. */
  endThreshold?: number
  isLoadingMore?: boolean
  /** False stops `onEndReached`. True also marks the total as unknown for assistive technology. */
  hasMore?: boolean
  error?: string | null
  onRetry?: () => void
  emptyState?: ReactNode
  /** Starts at the bottom, and follows new items while the user stays there. */
  stickToBottom?: boolean
  ref?: Ref<VirtualListHandle>
}
