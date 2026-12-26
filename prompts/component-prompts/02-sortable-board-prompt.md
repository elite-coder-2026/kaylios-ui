# Prompt 2: Drag-and-drop sortable board

Build a production-grade `SortableBoard` component in React and TypeScript: columns of cards that can be reordered and moved between columns by mouse, touch or keyboard.

## Project rules

- TypeScript strict mode. No `any`, no `@ts-ignore`, no non-null assertions used to silence the compiler.
- styled-components, imported as `import * as S from './SortableBoard.styles'`, with `$`-prefixed transient props. No Tailwind.
- Per-component folder: `SortableBoard.tsx`, `SortableBoard.styles.ts`, `SortableBoard.types.ts`, `SortableBoard.test.tsx`, `index.ts`. Put hooks and pure logic in their own files in the same folder.
- Wrap the board, each column and each item in a card with padding, border and border-radius.
- No native `<select>` elements.
- Async functions are arrow functions.
- No TanStack packages and no drag-and-drop library. Use Pointer Events, not the HTML5 drag API.

## API

- Generic over the item type: `SortableBoard<T>`.
- Controlled: `columns: { id: string; title: string; itemIds: string[]; limit?: number }[]` and `items: Record<string, T>`.
- `renderItem(item, state)`, `getItemLabel(item)` for announcements, and `canDrop(move)` returning a boolean.
- `onMove(move): Promise<void>`, where `move` is `{ itemId, fromColumnId, fromIndex, toColumnId, toIndex }`. `toIndex` is the index after the item has been removed from its source.

## Behavior

1. Start a mouse drag after 5px of movement, so clicks inside a card still work.
2. Start a touch drag after a 200ms hold. Movement before that is a scroll.
3. Never start a drag from a button, link, input or contenteditable element inside a card.
4. Render the dragged card in a portal overlay and leave a same-size placeholder in the list.
5. Work out the drop target from geometry, accounting for scroll that happens during the drag.
6. Auto-scroll the column vertically and the board horizontally near the edges, with speed based on distance to the edge.
7. Animate displaced cards with transforms. Skip animation under `prefers-reduced-motion`.
8. Apply moves optimistically. If `onMove` rejects, undo that move only and keep later successful moves.
9. Enforce `limit` and `canDrop` during the drag, and show rejected targets visually.
10. Cancel cleanly on Escape, `pointercancel` and window blur.

## Accessibility

- Each card has a drag handle button. Space or Enter lifts and drops, arrow keys move within and between columns, and Escape cancels.
- Announce lift, each move, drop, cancel and failure through a live region, with item label, position and column name.
- Return focus to the handle after drop or cancel.

## Edge cases to handle

- Dropping into an empty column.
- Dropping in the original position: do not call `onMove`.
- The dragged item or its column removed by a props update mid-drag.
- A second pointer touching down during a drag.
- Unmounting mid-drag: remove every listener and animation frame.

## Tests

Use Vitest, React Testing Library and user-event. Keep reorder, index and hit-testing logic in pure functions. Cover:

- Same-column moves up and down, cross-column moves, and moves into an empty column.
- Full keyboard flow, including cancel and announcements.
- Rollback of one failed move while a later move succeeds.
- `limit` and `canDrop` rejection.
- Listener cleanup on unmount.

## Done when

- `tsc --noEmit`, the linter and all tests pass. Run them and show the output.
- A demo page has four columns, 60 or more cards, a column limit and a switch that makes saves fail.
- There are no TODOs, stubs or placeholder branches.
- Report anything you could not verify, such as behavior on a physical touch device, as unverified.
