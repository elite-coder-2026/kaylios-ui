# Build a schema-driven dynamic table

Build a production-grade React 19 and TypeScript table that generates itself from a column schema and rows supplied at runtime. Neither is known at compile time, and both are untrusted.

## Files

- `tableModel.ts`: validation, header spans, sorting. No React imports.
- `DynamicTable.tsx`: rendering and UI state only.
- `DynamicTable.css`: all styles.
- `DynamicTable.test.tsx`: tests.

## Props

- `title: string`
- `columns: unknown`
- `rows: unknown`
- `rowKey: string`: the field holding each row's unique id
- `pageSize?: number`: default 25
- `locale?: string`

## Column schema

Each column has `key`, `label` and `type`, plus optional `group` (array of parent header labels, outermost first) and `sortable` (default true).

| Type | Accepts | Extra options |
|---|---|---|
| `text` | string | none |
| `number` | finite number or decimal string | `maximumFractionDigits` |
| `currency` | same as number | `currency` (ISO 4217, required) |
| `date` | `YYYY-MM-DD`, formatted in UTC so the day never shifts | none |
| `datetime` | ISO 8601 with a UTC offset | `timeZone` (IANA) |
| `boolean` | boolean, shown as Yes or No | none |
| `enum` | one of the declared values | `options: { value, label }[]` (required) |

Implement types as a registry, so adding one means adding one entry. Do not use a switch inside the cell component.

## Behavior

1. Validate the schema and rows at the boundary. Errors name the exact path, for example `rows[3].due: expected a real calendar date`. Show the error in the card with `role="alert"`.
2. Reject duplicate column keys, duplicate row ids, impossible dates such as 2026-02-30, unknown types, and numeric strings longer than 15 significant digits.
3. Treat null, missing and empty text as an empty cell shown as `—`. Read own properties only, never inherited ones.
4. Build multi-level headers from `group` with correct `colSpan` and `rowSpan`. Groups may have uneven depth. Same-named subgroups under different parents must not merge.
5. Clicking a header cycles ascending, descending, unsorted. Sorting is stable and keeps empty cells last in both directions. Text uses `Intl.Collator` with numeric ordering. Enums sort by declared order.
6. Sort the full row set before paging.
7. If the schema changes and the sorted column is gone, drop the sort. If rows shrink, clamp the page. Derive both during render, not in an effect.
8. Key rows and cells by id and column key, never by index. Memoize rows, and defer `Intl` formatting to visible cells.

## Accessibility and layout

- Use real table markup with `scope`, `aria-sort`, and buttons inside sortable headers.
- Keep the header sticky. Scroll the table inside its own focusable region, never the page.
- Right-align numeric columns with tabular figures.

## Out of scope

Filtering, cell editing, column resizing, virtualization and server-side paging.

## Code rules

- Strict TypeScript with `noUncheckedIndexedAccess`. No `any`, no non-null assertions, no unchecked casts.
- Arrow functions throughout. Any async function is an async arrow function.
- No runtime dependencies beyond React. Do not use TanStack.
- No native `<select>`.
- Wrap the component in a visible card with padding, border and border-radius.
- Support light and dark through CSS custom properties, with visible focus styles.
- No stubs, TODOs or placeholder logic.

## Before you deliver

Run the type checker and the tests, then load the component in a browser at 390px and 1200px wide. Fix everything you find in one pass. Tests must cover header spans, sorting for every type, empty-cell ordering, each rejection case, paging, page clamping, and removal of the sorted column. Report what you ran and the results.