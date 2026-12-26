# Prompt 1: Virtualized list with dynamic row heights

Build a production-grade `VirtualList` component in React and TypeScript.

## Project rules

- TypeScript strict mode. No `any`, no `@ts-ignore`, no non-null assertions used to silence the compiler.
- styled-components, imported as `import * as S from './VirtualList.styles'`, with `$`-prefixed transient props. No Tailwind.
- Per-component folder: `VirtualList.tsx`, `VirtualList.styles.ts`, `VirtualList.types.ts`, `VirtualList.test.tsx`, `index.ts`. Put hooks and pure logic in their own files in the same folder.
- Wrap the component in a card with padding, border and border-radius.
- No native `<select>` elements.
- Async functions are arrow functions.
- No TanStack packages and no virtualization library. Write the logic.

## API

- Generic over the item type: `VirtualList<T>`.
- Required props: `items`, `getKey(item, index)`, `renderItem(item, index)`, `estimateHeight` (number, or function of item and index), `height`, `label`.
- Optional props: `overscan` (default 5), `onEndReached`, `endThreshold` in pixels, `isLoadingMore`, `hasMore`, `error`, `onRetry`, `emptyState`, `stickToBottom`.
- Ref handle: `scrollToIndex(index, { align: 'start' | 'center' | 'end' | 'auto' })`, `scrollToKey(key, options)`, `getVisibleRange()`.

## Behavior

1. Render only the visible rows plus overscan.
2. Measure real row heights with one shared `ResizeObserver`. Cache heights by key, not index.
3. Use a Fenwick tree, or an equivalent structure, for offsets. Updating one height and finding the row at a scroll offset must both be O(log n).
4. When a row above the viewport changes height, correct `scrollTop` so visible content does not move.
5. When items are prepended, keep the same visible row at the same pixel position.
6. With `stickToBottom`, follow new items only when the user is already at the bottom.
7. Call `onEndReached` once per item count. Do not call it while loading, after an error, or when `hasMore` is false.
8. `scrollToIndex` must land correctly on rows that have not been measured: scroll by estimate, measure, correct, and stop after a fixed number of passes.
9. Keep a focused row mounted when it scrolls out of range, so focus is not lost.

## Accessibility

- Use `role="feed"` with `role="article"` rows, `aria-posinset`, `aria-setsize` (-1 while the total is unknown) and `aria-busy` while loading.
- Page Down and Page Up move focus between articles.

## Edge cases to handle

- Zero items, one item, and a list shorter than the viewport.
- Items removed while scrolled near the end.
- Container resized while scrolled.
- Duplicate keys: warn in development.
- Zero-height rows.

## Tests

Use Vitest, React Testing Library and user-event. jsdom has no layout, so put the offset math in pure functions, and mock `ResizeObserver` and element sizes for component tests. Cover:

- Offset tree: build, update, find-by-offset, checked against a naive implementation on randomized input.
- Mounted row count stays bounded with 100,000 items.
- Scroll position holds after a prepend and after a height change above the viewport.
- `onEndReached` fires once per item count.
- A focused row survives scrolling out of range.

## Done when

- `tsc --noEmit`, the linter and all tests pass. Run them and show the output.
- A demo page has 100,000 variable-height rows with prepend, append, remove and scroll-to-index controls.
- There are no TODOs, stubs or placeholder branches.
- Report anything you could not verify, such as real-browser scroll smoothness, as unverified.
