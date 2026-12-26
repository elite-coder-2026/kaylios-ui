import {
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import type { FocusEvent, KeyboardEvent, ReactNode } from 'react'
import { useVirtualizer } from './useVirtualizer'
import * as S from './VirtualList.styles'
import type { VirtualListProps } from './VirtualList.types'

interface VirtualRowProps {
  id: string
  index: number
  setSize: number
  detachedTop: number | null
  renderAt: (index: number) => ReactNode
  observe: (element: HTMLElement) => () => void
}

const VirtualRow = memo(({ id, index, setSize, detachedTop, renderAt, observe }: VirtualRowProps) => {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => (ref.current ? observe(ref.current) : undefined), [observe])
  return (
    <S.Row
      ref={ref}
      role="article"
      tabIndex={0}
      aria-posinset={index + 1}
      aria-setsize={setSize}
      data-index={index}
      data-row-id={id}
      $detachedTop={detachedTop}
    >
      {renderAt(index)}
    </S.Row>
  )
})
VirtualRow.displayName = 'VirtualRow'

export const VirtualList = <T,>({
  items,
  getKey,
  renderItem,
  estimateHeight,
  height,
  label,
  overscan = 5,
  onEndReached,
  endThreshold = 200,
  isLoadingMore = false,
  hasMore,
  error,
  onRetry,
  emptyState = 'No items',
  stickToBottom = false,
  ref,
}: VirtualListProps<T>) => {
  const viewportRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const feedRef = useRef<HTMLDivElement>(null)
  const pendingFocusRef = useRef<number | null>(null)
  const notifiedCountRef = useRef<number | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)

  const {
    layout,
    range,
    observeRow,
    handleScroll,
    cancelScroll,
    scrollToIndex,
    getVisibleRange,
    distanceToEnd,
  } = useVirtualizer({
    items,
    getKey,
    estimateHeight,
    height,
    overscan,
    stickToBottom,
    footerState: `${isLoadingMore}:${error ?? ''}`,
    viewportRef,
    footerRef,
  })

  useImperativeHandle(
    ref,
    () => ({
      scrollToIndex: (index, options) => scrollToIndex(index, options?.align ?? 'auto'),
      scrollToKey: (key, options) => {
        const index = layout.indexById.get(String(key))
        if (index !== undefined) scrollToIndex(index, options?.align ?? 'auto')
      },
      getVisibleRange,
    }),
    [layout, scrollToIndex, getVisibleRange],
  )

  const notifyIfAtEnd = () => {
    if (!onEndReached || isLoadingMore || error || hasMore === false) return
    if (notifiedCountRef.current === items.length || distanceToEnd() > endThreshold) return
    notifiedCountRef.current = items.length
    onEndReached()
  }

  // Runs after every render, because new items and measurements can bring the end closer.
  useEffect(notifyIfAtEnd)

  const focusPendingRow = () => {
    if (pendingFocusRef.current === null) return
    const row = feedRef.current?.querySelector<HTMLElement>(`[data-index="${pendingFocusRef.current}"]`)
    if (!row) return
    pendingFocusRef.current = null
    row.focus({ preventScroll: true })
  }

  useLayoutEffect(focusPendingRow)

  const renderAt = useCallback(
    (index: number): ReactNode => {
      const item = items[index]
      return item === undefined ? null : renderItem(item, index)
    },
    [items, renderItem],
  )

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = { PageDown: 1, PageUp: -1 }[event.key]
    if (step === undefined || event.defaultPrevented) return
    if (event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return
    const row = event.target instanceof Element ? event.target.closest<HTMLElement>('[data-row-id]') : null
    if (!row) return
    event.preventDefault()
    const next = Number(row.dataset.index) + step
    if (next < 0 || next >= items.length) return
    pendingFocusRef.current = next
    scrollToIndex(next, 'auto')
    focusPendingRow()
  }

  const handleFocus = (event: FocusEvent<HTMLDivElement>) => {
    setFocusedId(event.target.closest<HTMLElement>('[data-row-id]')?.dataset.rowId ?? null)
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    // Switching windows blurs the row but leaves it as the active element.
    if (!event.currentTarget.contains(document.activeElement)) setFocusedId(null)
  }

  const indexes = range
    ? Array.from({ length: range.end - range.start + 1 }, (_, offset) => range.start + offset)
    : []
  const focusedIndex = focusedId === null ? undefined : layout.indexById.get(focusedId)
  // Unmounting the focused row would drop focus to the page.
  if (range && focusedIndex !== undefined) {
    if (focusedIndex < range.start) indexes.unshift(focusedIndex)
    else if (focusedIndex > range.end) indexes.push(focusedIndex)
  }
  const rowsOffset = range ? layout.tree.offsetOf(range.start) : 0
  const isEmpty = items.length === 0 && !isLoadingMore && !error

  return (
    <S.Card>
      <S.Viewport
        ref={viewportRef}
        $height={height}
        onScroll={() => {
          handleScroll()
          notifyIfAtEnd()
        }}
        onWheel={cancelScroll}
        onTouchStart={cancelScroll}
        onPointerDown={cancelScroll}
      >
        <S.Feed
          ref={feedRef}
          role="feed"
          aria-label={label}
          aria-busy={isLoadingMore}
          $height={layout.tree.total}
          onKeyDown={handleKeyDown}
          onFocus={handleFocus}
          onBlur={handleBlur}
        >
          <S.Rows role="presentation" $offset={rowsOffset}>
            {indexes.map((index) => {
              const id = layout.ids[index]
              if (!range || id === undefined) return null
              const detached = index < range.start || index > range.end
              return (
                <VirtualRow
                  key={id}
                  id={id}
                  index={index}
                  setSize={hasMore ? -1 : items.length}
                  detachedTop={detached ? layout.tree.offsetOf(index) - rowsOffset : null}
                  renderAt={renderAt}
                  observe={observeRow}
                />
              )
            })}
          </S.Rows>
        </S.Feed>
        <div ref={footerRef}>
          {isEmpty && <S.Message>{emptyState}</S.Message>}
          {isLoadingMore && <S.Message role="status">Loading more…</S.Message>}
          {error && !isLoadingMore && (
            <S.ErrorMessage role="alert">
              {error}
              {onRetry && (
                <S.RetryButton type="button" onClick={onRetry}>
                  Retry
                </S.RetryButton>
              )}
            </S.ErrorMessage>
          )}
        </div>
      </S.Viewport>
    </S.Card>
  )
}
