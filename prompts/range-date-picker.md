# Build a date range picker

Build a production-grade React 19 and TypeScript date range picker with typed input, a calendar grid and full keyboard support.

## Files

- `calendarModel.ts`: date arithmetic, parsing, constraints and grid generation. No React imports.
- `DateRangePicker.tsx`: inputs, popover and range state.
- `CalendarMonth.tsx`: one month grid.
- `DateRangePicker.css`: all styles.
- `DateRangePicker.test.tsx`: tests.

## Props

- `label: string`
- `value: { start: string | null; end: string | null }`: calendar dates as `YYYY-MM-DD`
- `onChange: (value) => void`: called only with a complete valid range or a fully cleared one
- `min?: string`, `max?: string`
- `isDateDisabled?: (date: string) => boolean`
- `minNights?: number`, `maxNights?: number`
- `allowDisabledInside?: boolean`: default false
- `locale?: string`
- `today?: string`: injectable for tests

## Date handling

1. These are calendar dates, not instants. Do all arithmetic on year, month and day in UTC. A result must never depend on the viewer's time zone or a daylight saving change.
2. The only place the local time zone matters is the default for `today`.
3. Take month names, weekday names and field order from `Intl`. Take the first day of the week from `Intl.Locale` week info where available, with a documented fallback.
4. Reject impossible dates such as 2026-02-30. Never roll them over.

## Behavior

1. The first pick sets the start and the second sets the end. If the second is earlier, swap them.
2. Preview the range on hover and on keyboard focus while the end is pending.
3. Enforce min, max, disabled dates and night limits in both the grid and typed input, using the same function. When `allowDisabledInside` is false, a range may not span a disabled date.
4. Both ends can be typed in the locale's field order or as ISO. Validate on blur and Enter, keep the text the user typed, and show the specific reason it was rejected beside the field.
5. Opening the popover shows the month of the current start, or today's month.
6. Closing with only a start chosen restores the last committed value.
7. Provide a Clear button. Show two months side by side when there is room and one when there is not.
8. Disable previous and next month buttons at the min and max bounds.

## Keyboard in the grid

- Arrow keys move by day and week, crossing month boundaries.
- Home and End move to the start and end of the week.
- Page Up and Page Down move by month, and with Shift by year. Clamp the day, so January 31 goes to February 28 or 29.
- Enter and Space select. Escape closes the popover and returns focus to the control that opened it.

## Accessibility and layout

- Use `role="grid"` with a roving `tabIndex`, so exactly one day is tabbable.
- Each day has a full spoken label, including its range state and whether it is unavailable. Disabled days stay focusable and carry `aria-disabled`.
- Announce month changes and the completed range through a polite live region.
- Link field errors with `aria-describedby` and `aria-invalid`.
- The popover flips when there is no room and is never clipped by scrolling ancestors.

## Out of scope

Time selection, preset ranges and non-Gregorian calendars.

## Code rules

- Strict TypeScript with `noUncheckedIndexedAccess`. No `any`, no non-null assertions, no unchecked casts.
- Arrow functions throughout. Any async function is an async arrow function.
- No runtime dependencies beyond React and React DOM. No date library. Do not use TanStack.
- No native `<select>` or `<input type="date">`.
- Wrap the component in a visible card with padding, border and border-radius.
- Support light and dark through CSS custom properties, with visible focus styles.
- No stubs, TODOs or placeholder logic.

## Before you deliver

Run the type checker, then run the tests under `TZ=America/Chicago`, `TZ=Pacific/Kiritimati` and `TZ=UTC`. Load the component in a browser at 390px and 1200px wide. Fix everything you find in one pass. Tests must cover leap years, month-end clamping, daylight saving weeks, reversed picks, every constraint in both grid and typed input, two locales with different field orders and week starts, and every key listed above. Report what you ran and the results.