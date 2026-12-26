import { compileCalendar } from './calendar.ts'
import type { CompiledCalendar } from './calendar.ts'
import { parseInstant } from './instant.ts'
import type { EpochMs } from './instant.ts'
import type { WorkCalendar, WorkInterval } from './types.ts'

export const OFFICE_HOURS: WorkInterval[] = [{ start: '09:00', end: '17:00' }]

/** Monday to Friday, 9:00 to 17:00 in UTC, unless told otherwise. */
export const officeCalendar = (changes: Partial<WorkCalendar> = {}): WorkCalendar => ({
  timeZone: 'UTC',
  week: { 1: OFFICE_HOURS, 2: OFFICE_HOURS, 3: OFFICE_HOURS, 4: OFFICE_HOURS, 5: OFFICE_HOURS, 6: [], 7: [] },
  exceptions: [],
  ...changes,
})

export const everyDay = (intervals: WorkInterval[]): WorkCalendar['week'] => ({
  1: intervals,
  2: intervals,
  3: intervals,
  4: intervals,
  5: intervals,
  6: intervals,
  7: intervals,
})

export const compiled = (calendar: WorkCalendar): CompiledCalendar => {
  const result = compileCalendar(calendar)
  if (!result.ok) throw new Error(result.problems.join(' '))
  return result.calendar
}

export const at = (text: string): EpochMs => {
  const instant = parseInstant(text)
  if (instant === null) throw new Error(`Not an instant: ${text}`)
  return instant
}
