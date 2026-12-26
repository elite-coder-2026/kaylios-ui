# Build a stackable modal dialog

Build a production-grade React 19 and TypeScript modal dialog that handles stacking, focus, scroll locking, exit animation and guarded closing.

## Files

- `dialogStack.ts`: module-level stack, scroll lock and background inerting. No React imports.
- `Dialog.tsx`: the component.
- `Dialog.css`: all styles.
- `Dialog.test.tsx`: tests.

## Props

- `open: boolean`
- `onOpenChange: (open: boolean) => void`
- `title: string`
- `description?: string`
- `children: ReactNode`
- `footer?: ReactNode`
- `role?: 'dialog' | 'alertdialog'`: default `dialog`
- `dismissible?: boolean`: default true. When false, Escape and backdrop presses do nothing and the close button is hidden.
- `onBeforeClose?: () => boolean | Promise<boolean>`: returning false keeps the dialog open
- `initialFocusRef?: RefObject<HTMLElement | null>`
- `returnFocusRef?: RefObject<HTMLElement | null>`

## Behavior

1. Render through a portal into `document.body`. Render nothing on the server.
2. The component is controlled. It requests closing through `onOpenChange` and never hides itself.
3. Keep it mounted until the exit animation ends, with a fallback if the end event never fires. Reopening during the exit must work. Skip the animation under `prefers-reduced-motion`.
4. Dialogs can open other dialogs. Only the top one responds to Escape and backdrop presses. They may close in any order without corrupting the stack.
5. Everything outside the top dialog is inert, including lower dialogs. Restore each element's original `inert` value afterward, not simply false.
6. Lock page scrolling while any dialog is open, without a layout shift from the missing scrollbar. Restore the original styles and scroll position when the last one closes.
7. A backdrop press closes only if the pointer went down and came up on the backdrop. Dragging a text selection out of the dialog must not close it.
8. While an async `onBeforeClose` is pending, ignore further close requests and mark the dialog busy. If it rejects, stay open and rethrow the error so it reaches the caller's error reporting.
9. Events inside the dialog must not trigger the opener's click-outside or key handlers through React's portal bubbling.
10. Behave correctly under Strict Mode's double effects and when unmounted while open.

## Focus

- On open, focus `initialFocusRef`, then the first focusable element in the content, then the dialog itself.
- Tab and Shift+Tab wrap inside the dialog. Recompute the focusable elements on each press, since content changes. Handle radio groups, disabled fieldsets, hidden elements and `contenteditable`.
- On close, focus `returnFocusRef`, then the element focused before opening. If that is no longer in the document, fall back to a sensible place instead of leaving focus on `body`.
- Ignore Escape during IME composition.

## Accessibility and layout

- Set `aria-modal`, `aria-labelledby`, and `aria-describedby` when there is a description.
- The body scrolls while the header and footer stay visible. The dialog fits a 320px viewport and stays usable with an on-screen keyboard open.

## Out of scope

Drawers, dragging, resizing and an imperative `confirm()` API.

## Code rules

- Strict TypeScript with `noUncheckedIndexedAccess`. No `any`, no non-null assertions, no unchecked casts.
- Arrow functions throughout. Any async function is an async arrow function.
- No runtime dependencies beyond React and React DOM. Do not use TanStack.
- Do not use the native `<dialog>` element or a native `<select>`.
- The dialog panel is a visible card with padding, border and border-radius.
- Support light and dark through CSS custom properties, with visible focus styles.
- No stubs, TODOs or placeholder logic.

## Before you deliver

Run the type checker and the tests, then check focus wrapping, scroll lock and exit animation in a real browser at 390px and 1200px wide, since jsdom does not cover them. Fix everything you find in one pass. Tests must cover three stacked dialogs closed out of order, restored `inert` and scroll styles, a removed opener, the backdrop drag case, async close that resolves false and one that rejects, reopening during exit, unmounting while open, and Strict Mode. Report what you ran and the results. Motherfucker