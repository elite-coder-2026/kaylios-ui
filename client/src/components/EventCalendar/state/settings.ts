import { createContext, use } from 'react'
import { createCalendarLocale, parseIso } from '../../date-range-picker/calendarModel'
import type { CalendarLocale } from '../../date-range-picker/calendarModel'
import { createFormats } from '../core/formats'
import type { CalendarFormats, EventFormats } from '../core/formats'
import { createTimeInput } from '../core/timeInput'
import type { TimeInput } from '../core/timeInput'
import { isValidTimeZone } from '../core/zonedTime'
import type { CalendarDate, Weekday } from '../EventCalendar.types'

export interface LocaleSettings {
  /** Undefined for the browser's own. */
  locale: string | undefined
  /** Date names and date input of the locale. */
  dates: CalendarLocale
  timeInput: TimeInput
  formats: CalendarFormats
}

export interface CalendarSettings extends LocaleSettings {
  timeZone: string
  eventFormats: EventFormats
  weekStartsOn: Weekday
  today: CalendarDate
}

const isValidLocale = (locale: string): boolean => {
  try {
    return Intl.getCanonicalLocales(locale).length > 0
  } catch {
    return false
  }
}

export const createLocaleSettings = (locale: string | undefined): LocaleSettings => {
  const usable = locale !== undefined && isValidLocale(locale) ? locale : undefined
  return {
    locale: usable,
    dates: createCalendarLocale(usable),
    timeInput: createTimeInput(usable),
    formats: createFormats(usable),
  }
}

export const resolveTimeZone = (timeZone: string | undefined): string =>
  timeZone !== undefined && isValidTimeZone(timeZone)
    ? timeZone
    : new Intl.DateTimeFormat().resolvedOptions().timeZone

const DEFAULT_SLOT_MINUTES = 15
const isUsableSlot = (minutes: number): boolean => Number.isInteger(minutes) && minutes > 0 && minutes <= 1440

/** The visible hours in minutes. Falls back to the whole day when they make no sense. */
export const resolveDayHours = (startHour = 0, endHour = 24): { dayStart: number; dayEnd: number } =>
  startHour >= 0 && endHour <= 24 && startHour < endHour
    ? { dayStart: startHour * 60, dayEnd: endHour * 60 }
    : { dayStart: 0, dayEnd: 1440 }

/** The drag step in minutes. Steps that do not fit in a day fall back to the default. */
export const resolveSlotMinutes = (slotMinutes = DEFAULT_SLOT_MINUTES): number =>
  isUsableSlot(slotMinutes) ? slotMinutes : DEFAULT_SLOT_MINUTES

interface CheckedProps {
  slotMinutes: number | undefined
  locale: string | undefined
  timeZone: string | undefined
  date: CalendarDate | undefined
  defaultDate: CalendarDate | undefined
  dayStartHour: number | undefined
  dayEndHour: number | undefined
}

/** Explains props that cannot be used. The calendar falls back to the browser's settings or today. */
export const findPropProblems = ({
  locale,
  timeZone,
  date,
  defaultDate,
  dayStartHour = 0,
  dayEndHour = 24,
  slotMinutes = DEFAULT_SLOT_MINUTES,
}: CheckedProps): string[] => {
  const badDate = [date, defaultDate].find((value) => value !== undefined && parseIso(value) === null)
  return [
    ...(locale !== undefined && !isValidLocale(locale) ? [`unknown locale "${locale}"`] : []),
    ...(timeZone !== undefined && !isValidTimeZone(timeZone) ? [`unknown IANA time zone "${timeZone}"`] : []),
    ...(badDate === undefined ? [] : [`expected a real date as YYYY-MM-DD, got "${badDate}"`]),
    ...(dayStartHour >= 0 && dayEndHour <= 24 && dayStartHour < dayEndHour
      ? []
      : [`dayStartHour ${dayStartHour} and dayEndHour ${dayEndHour} must be in order, from 0 to 24`]),
    ...(isUsableSlot(slotMinutes) ? [] : [`slotMinutes must be a whole number from 1 to 1440, got ${slotMinutes}`]),
  ]
}

export const SettingsContext = createContext<CalendarSettings | null>(null)

export const useSettings = (): CalendarSettings => {
  const settings = use(SettingsContext)
  if (!settings) throw new Error('This component must be rendered inside an EventCalendar')
  return settings
}
