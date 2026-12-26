# Build a virtualized tree view

Build a production-grade React 19 and TypeScript tree view with lazy-loaded branches, tri-state checkboxes and virtualized rows. It must stay responsive with 50,000 loaded nodes.

## Files

- `treeModel.ts`: normalized state, flattening and check logic. No React imports.
- `useTreeLoader.ts`: branch loading, cancellation and errors.
- `TreeView.tsx`: rendering, focus and virtualization.
- `TreeView.css`: all styles.
- `TreeView.test.tsx`: tests.

## Props

- `label: string`
- `roots: readonly TreeNode[]`
- `loadChildren: (args: { id: string; signal: AbortSignal }) => Promise<readonly TreeNode[]>`
- `checked: CheckState`
- `onCheckedChange: (next: CheckState) => void`
- `onActivate?: (id: string) => void`
- `height: number`, `rowHeight?: number`: default 32

`TreeNode` is `{ id: string; label: string; hasChildren: boolean; children?: readonly TreeNode[]; disabled?: boolean }`.

`CheckState` must represent a checked branch whose children have not been loaded. Store rules rather than a flat id list: a set of explicitly checked ids and a set of explicitly unchecked ids, where the nearest ancestor with a rule decides. Normalize it so equal selections always produce equal state.

## Behavior

1. Store nodes in a map keyed by id with parent references. Derive the visible list by flattening only the expanded branches.
2. Load children the first time a branch is expanded and cache them. Collapsing during a load aborts it. Expanding again starts a new one.
3. Show loading, failure with Retry, and empty states as rows inside the branch.
4. Checking a parent checks every descendant, including those loaded later. Unchecking one descendant makes its ancestors indeterminate. Checking all children again collapses to a single rule on the parent.
5. Disabled nodes keep their state when a parent changes, and that is reflected in the parent's tri-state.
6. Reject duplicate ids and cycles from the loader with an error naming the id. Do not overflow the stack on a tree 10,000 levels deep.
7. Render only visible rows plus a small overscan. Toggling one checkbox must not re-render unaffected rows.
8. If a branch containing the focused row collapses, move focus to that branch.

## Keyboard

- Up and Down move through visible rows. Home and End go to the first and last.
- Right expands a closed branch, or moves to the first child of an open one.
- Left collapses an open branch, or moves to the parent.
- Space toggles the checkbox. Enter calls `onActivate`.
- Typing letters jumps to the next visible row whose label starts with them, with the buffer resetting after 500ms.

## Accessibility and layout

- Use `role="tree"` and `role="treeitem"` with `aria-level`, `aria-expanded`, `aria-checked` (including `mixed`) and `aria-busy`. Because rows are virtualized, also set `aria-setsize` and `aria-posinset`.
- Focus must survive the focused row scrolling out of view. Use `aria-activedescendant` on the tree and keep the active row mounted.
- Long labels truncate, with the full text still available to assistive technology.

## Out of scope

Drag reordering, renaming, search and variable row heights.

## Code rules

- Strict TypeScript with `noUncheckedIndexedAccess`. No `any`, no non-null assertions, no unchecked casts.
- Arrow functions throughout. Any async function is an async arrow function.
- No runtime dependencies beyond React. Write the virtualization yourself. Do not use TanStack.
- No native `<select>`.
- Wrap the component in a visible card with padding, border and border-radius.
- Support light and dark through CSS custom properties, with visible focus styles.
- No stubs, TODOs or placeholder logic.

## Before you deliver

Run the type checker and the tests, then load the component in a browser at 390px and 1200px wide with 50,000 nodes and measure expand, toggle and scroll times. Fix everything you find in one pass. Tests must cover check rules across unloaded branches, disabled descendants, normalization, abort and retry, cycles, deep trees, focus after collapse, and every key listed above. Report what you ran, the results and the measured times.