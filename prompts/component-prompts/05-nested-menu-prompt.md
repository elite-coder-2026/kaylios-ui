# Prompt 5: Nested menu and context menu

Build a production-grade `Menu` component in React and TypeScript that supports button menus, right-click context menus and nested submenus.

## Project rules

- TypeScript strict mode. No `any`, no `@ts-ignore`, no non-null assertions used to silence the compiler.
- styled-components, imported as `import * as S from './Menu.styles'`, with `$`-prefixed transient props. No Tailwind.
- Per-component folder: `Menu.tsx`, `Menu.styles.ts`, `Menu.types.ts`, `Menu.test.tsx`, `index.ts`. Put hooks and pure logic in their own files in the same folder.
- Wrap every menu panel in a card with padding, border and border-radius.
- No native `<select>` elements.
- Async functions are arrow functions.
- No TanStack packages, and no menu, popover or positioning library.

## API

Compound components: `Menu.Root`, `Menu.Trigger`, `Menu.ContextTrigger`, `Menu.Content`, `Menu.Item`, `Menu.CheckboxItem`, `Menu.RadioGroup`, `Menu.RadioItem`, `Menu.Group`, `Menu.Label`, `Menu.Separator`, `Menu.Sub`, `Menu.SubTrigger`, `Menu.SubContent`.

- `Menu.Root` works controlled (`open`, `onOpenChange`) or uncontrolled (`defaultOpen`).
- `Menu.Item` takes `onSelect(event)`, `disabled`, `textValue` and `shortcut`. Calling `event.preventDefault()` in `onSelect` keeps the menu open.
- `Menu.Content` takes `side`, `align`, `sideOffset` and `collisionPadding`.
- `shortcut` is display only and does not register a key handler.

## Behavior

1. Render panels in a portal, positioned against the trigger or the pointer.
2. Flip to the opposite side when there is no room, shift to stay in the viewport, and scroll inside the panel when it is taller than the viewport.
3. Reposition on scroll, resize and content size change.
4. Open submenus on hover after a short delay.
5. Use a safe triangle between the pointer and the submenu, so moving diagonally across sibling items does not close it. Fall back to normal hover when the pointer stops.
6. Only one submenu is open per level.
7. An outside press closes the whole tree. Only the topmost layer handles Escape.
8. Opening one context menu closes any other. Right-clicking elsewhere in the same region moves the menu.
9. Support long press on touch for context menus, canceled by movement.
10. Keep hover and keyboard highlight as one shared state, so two items are never highlighted.

## Accessibility

- Follow the ARIA menu button and menu patterns, with roles `menu`, `menuitem`, `menuitemcheckbox`, `menuitemradio`, `group` and `separator`.
- Set `aria-haspopup`, `aria-expanded` and `aria-controls` on triggers.
- Up and Down move with wrapping. Home and End jump. Right opens a submenu and Left closes it, reversed in right-to-left layouts. Enter and Space select.
- Escape closes the current level and returns focus to its trigger. Tab closes the whole tree.
- Typeahead matches multiple characters, resets after 500ms, and cycles when one letter is repeated.
- Disabled items can receive focus but cannot be selected.
- The Shift+F10 and Context Menu keys open context menus at the focused element.

## Edge cases to handle

- A trigger removed while its menu is open.
- Items added, removed or disabled while the menu is open.
- Every item disabled, or no items.
- A menu opened inside a modal: do not fight its focus trap or its Escape handler.
- React Strict Mode double-mounting.

## Tests

Use Vitest, React Testing Library and user-event. Put positioning, safe-triangle and typeahead logic in pure functions. Cover:

- Flip, shift and max-height results at every viewport edge.
- Points inside and outside the safe triangle, for left and right submenus.
- The full keyboard map, including right-to-left.
- Typeahead buffering, reset and cycling.
- Focus return after each way of closing.
- Escape closing one level at a time.
- Controlled and uncontrolled use.

## Done when

- `tsc --noEmit`, the linter and all tests pass. Run them and show the output.
- A demo page has a button menu, a context menu, three submenu levels, checkbox and radio items, and triggers in all four corners.
- There are no TODOs, stubs or placeholder branches.
- Report anything you could not verify, such as real screen reader output, as unverified.
