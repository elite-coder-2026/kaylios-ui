# Build an async multi-select combobox

Build a production-grade React 19 and TypeScript combobox that searches a remote source as the user types and supports single or multiple selection.

## Files

- `comboboxModel.ts`: reducer and pure helpers. No React imports.
- `useAsyncOptions.ts`: debounced loading, cancellation and paging.
- `Combobox.tsx`: rendering and event wiring.
- `Combobox.css`: all styles.
- `Combobox.test.tsx`: tests.

## Props

- `label: string`
- `mode: 'single' | 'multiple'`: a discriminated union, so `value` and `onChange` are typed correctly for each mode
- `value`: `Option | null` for single, `readonly Option[]` for multiple
- `onChange`: receives the same shape as `value`
- `loadOptions: (args: { query: string; cursor: string | null; signal: AbortSignal }) => Promise<{ options: readonly Option[]; nextCursor: string | null }>`
- `debounceMs?: number`: default 250
- `disabled?: boolean`
- `error?: string`: external validation message
- `name?: string`: when set, render hidden inputs so the value submits with a form

`Option` is `{ id: string; label: string; description?: string; disabled?: boolean }`.

## Behavior

1. Abort the previous request when the query changes, the list closes or the component unmounts. A slow earlier response must never overwrite a newer one, even if the loader ignores the abort signal.
2. Show separate states for loading, no matches, failure with a Retry button, and loading more. An abort is not a failure.
3. Load the next page when the user nears the end of the list. Never request the same cursor twice, and drop duplicate ids across pages.
4. Compare options by `id`, never by object reference.
5. In multiple mode, show selections as removable tags and keep the list open after each pick. Backspace in an empty input removes the last tag.
6. In single mode, picking closes the list and puts the label in the input. Leaving without picking restores the selected label.
7. Ignore Enter and arrow keys during IME composition.
8. Close on outside pointer press and on focus leaving the component. Clicking an option must not blur the input first.
9. Highlight matched text by splitting the string into React nodes. Never inject HTML.

## Keyboard

- Down and Up open the list and move the active option, skipping disabled ones.
- Home and End move the text cursor.
- Enter selects the active option, and does not submit the form while the list is open.
- Escape closes the list. A second Escape clears the query.
- Tab closes the list and moves on without selecting.

## Accessibility and layout

- Follow the WAI-ARIA combobox pattern: `role="combobox"`, `aria-expanded`, `aria-controls`, `aria-activedescendant`, and a `listbox` with `option` children. DOM focus stays in the input.
- Announce the result count and loading changes through a polite live region.
- Tag remove buttons are named for their tag, for example "Remove Chicago". After removal, focus returns to the input.
- Position the list so it flips above when there is no room below, is not clipped by scrolling ancestors, and follows the input on scroll and resize.

## Out of scope

Creating new options, grouped options and drag-reordering tags.

## Code rules

- Strict TypeScript with `noUncheckedIndexedAccess`. No `any`, no non-null assertions, no unchecked casts.
- Arrow functions throughout. Any async function is an async arrow function.
- No runtime dependencies beyond React and React DOM. Do not use TanStack.
- No native `<select>` or `<datalist>`.
- Wrap the component in a visible card with padding, border and border-radius.
- Support light and dark through CSS custom properties, with visible focus styles.
- No stubs, TODOs or placeholder logic.

## Before you deliver

Run the type checker and the tests, then use the component in a browser at 390px and 1200px wide with keyboard only. Fix everything you find in one pass. Tests must cover out-of-order responses, abort on unmount, retry, paging without duplicates, every key listed above, IME composition, both modes and form submission. Report what you ran and the results.