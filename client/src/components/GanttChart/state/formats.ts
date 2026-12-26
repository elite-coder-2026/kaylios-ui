import { createCalendarLocale } from '../../date-range-picker/calendarModel'
import type { CalendarLocale } from '../../date-range-picker/calendarModel'
import { createTimeInput } from '../../EventCalendar/core/timeInput'
import type { TimeInput } from '../../EventCalendar/core/timeInput'
import type { EpochMs } from '../engine/instant.ts'
import { isValidTimeZone } from '../engine/zone.ts'
import { createUnitLabels } from '../timeline/timeScale'

export interface GanttFormats {
  /** The zone of the working calendar, in which all dates are shown and entered. */
  timeZone: string
  dates: CalendarLocale
  time: TimeInput
  formatDateTime: (instant: EpochMs) => string
  formatPercent: (progress: number) => string
  /** The text of a cell in the header of the timeline. */
  formatUnit: ReturnType<typeof createUnitLabels>
}

export const isValidLocale = (locale: string | undefined): boolean => {
  try {
    Intl.getCanonicalLocales(locale)
    return true
  } catch {
    return false
  }
}

/** Falls back to the browser's locale and to UTC, so that wrong settings do not crash the page. */
export const createFormats = (requested: string | undefined, requestedZone: string): GanttFormats => {
  const locale = isValidLocale(requested) ? requested : undefined
  const timeZone = isValidTimeZone(requestedZone) ? requestedZone : 'UTC'
  const dateTime = new Intl.DateTimeFormat(locale, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    timeZone,
  })
  const percent = new Intl.NumberFormat(locale, { style: 'percent', maximumFractionDigits: 0 })
  return {
    timeZone,
    dates: createCalendarLocale(locale),
    time: createTimeInput(locale),
    formatDateTime: (instant) => dateTime.format(instant),
    formatPercent: (progress) => percent.format(progress / 100),
    formatUnit: createUnitLabels(locale, timeZone),
  }
}
