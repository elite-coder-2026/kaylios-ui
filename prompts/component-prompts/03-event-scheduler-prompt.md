# Prompt 3: Event calendar and scheduler

Build a production-grade `EventScheduler` component in React and TypeScript with month, week and day views.

## Project rules

- TypeScript strict mode. No `any`, no `@ts-ignore`, no non-null assertions used to silence the compiler.
- styled-components, imported as `import * as S from './EventScheduler.styles'`, with `$`-prefixed transient props. No Tailwind.
- Per-component folder: `EventScheduler.tsx`, `EventScheduler.styles.ts`, `EventScheduler.types.ts`, `EventScheduler.test.tsx`, `index.ts`. Put each view, hook and pure logic module in its own file.
- Wrap the scheduler and each event in a card with padding, border and border-radius.
- No native `<select>` elements. The view switcher and any picker are custom, with click-outside handling.
- Async functions are arrow functions.
- No TanStack packages and no calendar library. Luxon is allowed for time zone math.

## API

- Timed event: `{ id, title, kind: 'timed', start, end }`, with `start` and `end` as UTC ISO strings.
- All-day event: `{ id, title, kind: 'allDay', startDate, endDate }`, with `YYYY-MM-DD` dates and an exclusive end. Never convert these through a time zone.
- Props: `events`, `timeZone` (IANA name), `view`, `date`, `onViewChange`, `onDateChange`, `weekStartsOn`, `locale`, `slotMinutes` (default 15), `renderEvent`, `isLoading`, `error`, `onRetry`.
- Callbacks: `onRangeChange(range)`, `onCreate(range)`, `onEventClick(event)`, and `onEventChange(event, next): Promise<void>`.

## Behavior

1. Week and day views lay out overlapping events in columns. Group connected overlaps, assign the lowest free column, and let an event widen into empty columns on its right.
2. Events that touch end-to-start do not overlap.
3. Split events across midnight into per-day segments, with only the true start and end resizable.
4. Month view gives multi-day events the same lane across a week, and shows a "+N more" popover when lanes run out.
5. Drag to create, move and resize, snapping to `slotMinutes`. Moving keeps the duration.
6. Update optimistically and roll back that event if `onEventChange` rejects.
7. Show a current-time line in the chosen time zone and update it each minute.
8. Daylight saving days have 23 or 25 hours. Render them correctly, and distinguish the repeated hour in labels.
9. Format all dates and times with `Intl.DateTimeFormat`.

## Accessibility

- Month view follows the ARIA grid pattern: roving tabindex, arrow keys, Home, End, Page Up and Page Down.
- Every event is focusable, with an accessible name that includes title, date and time.
- Provide a keyboard way to move and resize events, with live announcements.
- Popovers close on Escape and return focus.

## Edge cases to handle

- Zero-duration events: give them a minimum visible height.
- Events where the end is before the start: reject them with a development warning.
- 50 or more events in one day.
- The `timeZone` prop changing while mounted.
- A drag dropped outside the grid: cancel it.

## Tests

Use Vitest, React Testing Library and user-event with a fixed clock. Keep layout and date math in pure functions. Cover:

- Overlap layout: disjoint, touching, nested, chained and identical events.
- Both daylight saving changes in `America/Chicago`, plus one zone with a half-hour offset.
- All-day events staying on the same date in every time zone.
- Midnight splitting, month lanes and overflow count.
- Move, resize and rollback.
- Keyboard grid navigation across a month boundary.

## Done when

- `tsc --noEmit`, the linter and all tests pass. Run them and show the output.
- A demo page has overlapping, all-day, multi-day and midnight-crossing events, plus a time zone switcher.
- There are no TODOs, stubs or placeholder branches.
- Report anything you could not verify as unverified.
