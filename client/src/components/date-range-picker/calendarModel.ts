/** Calendar dates are `YYYY-MM-DD` strings, which also compare correctly as text. */
export type IsoDate = string

export interface DateRange {
  start: IsoDate | null
  end: IsoDate | null
}

export interface Constraints {
  min?: IsoDate | undefined
  max?: IsoDate | undefined
  minNights?: number | undefined
  maxNights?: number | undefined
  isDateDisabled?: ((date: IsoDate) => boolean) | undefined
  allowDisabledInside: boolean
}

interface DateParts {
  year: number
  month: number
  day: number
}

const DAY_MS = 86_400_000
const MIN_DATE = '0001-01-01'
const MAX_DATE = '9999-12-31'

const daysInMonth = (year: number, month: number): number => {
  if (month === 2) return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0 ? 29 : 28
  return [4, 6, 9, 11].includes(month) ? 30 : 31
}

const toIso = ({ year, month, day }: DateParts): IsoDate =>
  [String(year).padStart(4, '0'), String(month).padStart(2, '0'), String(day).padStart(2, '0')].join('-')

const createDate = (year: number, month: number, day: number): IsoDate | null =>
  year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month)
    ? toIso({ year, month, day })
    : null

export const parseIso = (text: string): IsoDate | null => {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text)
  return match ? createDate(Number(match[1]), Number(match[2]), Number(match[3])) : null
}

/** Rejects bad props early instead of letting an invalid date spread through the arithmetic. */
export const assertIso = (date: string | null | undefined, name: string): void => {
  if (date != null && parseIso(date) === null) {
    throw new RangeError(`${name}: expected a real date as YYYY-MM-DD, got ${JSON.stringify(date)}`)
  }
}

const partsOf = (date: IsoDate): DateParts => ({
  year: Number(date.slice(0, 4)),
  month: Number(date.slice(5, 7)),
  day: Number(date.slice(8, 10)),
})

/** Date-only ISO strings parse as UTC midnight, so no local time zone is involved. */
const toUtc = (date: IsoDate): Date => new Date(date)

export const addDays = (date: IsoDate, days: number): IsoDate => {
  const next = new Date(toUtc(date).getTime() + days * DAY_MS)
  const year = next.getUTCFullYear()
  if (year < 1) return MIN_DATE
  return year > 9999 ? MAX_DATE : next.toISOString().slice(0, 10)
}

export const addMonths = (date: IsoDate, months: number): IsoDate => {
  const { year, month, day } = partsOf(date)
  const total = year * 12 + (month - 1) + months
  const nextYear = Math.floor(total / 12)
  const nextMonth = (total % 12) + 1
  if (nextYear < 1) return MIN_DATE
  if (nextYear > 9999) return MAX_DATE
  return toIso({ year: nextYear, month: nextMonth, day: Math.min(day, daysInMonth(nextYear, nextMonth)) })
}

export const nightsBetween = (start: IsoDate, end: IsoDate): number =>
  Math.round((toUtc(end).getTime() - toUtc(start).getTime()) / DAY_MS)

export const monthOf = (date: IsoDate): IsoDate => `${date.slice(0, 7)}-01`

const weekdayOf = (date: IsoDate): number => toUtc(date).getUTCDay()

export const startOfWeek = (date: IsoDate, firstDay: number): IsoDate =>
  addDays(date, -((weekdayOf(date) - firstDay + 7) % 7))

export const endOfWeek = (date: IsoDate, firstDay: number): IsoDate =>
  addDays(startOfWeek(date, firstDay), 6)

/** Weeks of one month. Slots outside the month are null, so no date appears in two grids. */
export const monthGrid = (
  month: IsoDate,
  firstDay: number,
): readonly (readonly (IsoDate | null)[])[] => {
  const { year, month: number } = partsOf(month)
  const lead = (weekdayOf(monthOf(month)) - firstDay + 7) % 7
  const count = daysInMonth(year, number)
  return Array.from({ length: Math.ceil((lead + count) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_slot, weekday) =>
      createDate(year, number, week * 7 + weekday - lead + 1),
    ),
  )
}

export const orderRange = (a: IsoDate, b: IsoDate): { start: IsoDate; end: IsoDate } =>
  a <= b ? { start: a, end: b } : { start: b, end: a }

/** Stops keyboard movement at the bounds without trapping focus that is already past them. */
export const clampMove = (from: IsoDate, to: IsoDate, { min, max }: Constraints): IsoDate => {
  if (max !== undefined && to > max && to > from) return from > max ? from : max
  if (min !== undefined && to < min && to < from) return from < min ? from : min
  return to
}

/** The only place the viewer's time zone matters: which calendar date it is right now. */
export const localToday = (): IsoDate => {
  const now = new Date()
  return toIso({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() })
}

export interface Rejection {
  field: 'start' | 'end'
  message: string
}

const nights = (count: number): string => `${count} ${count === 1 ? 'night' : 'nights'}`

const checkDate = (date: IsoDate, constraints: Constraints, format: DateFormatter): string | null => {
  const { min, max, isDateDisabled } = constraints
  if (min !== undefined && date < min) return `Choose ${format(min)} or later.`
  if (max !== undefined && date > max) return `Choose ${format(max)} or earlier.`
  return isDateDisabled?.(date) ? `${format(date)} is unavailable.` : null
}

/** The single rule for grid picks and typed input. A null end checks only the start. */
export const checkRange = (
  start: IsoDate,
  end: IsoDate | null,
  constraints: Constraints,
  format: DateFormatter,
): Rejection | null => {
  const startProblem = checkDate(start, constraints, format)
  if (startProblem) return { field: 'start', message: startProblem }
  if (end === null) return null
  const endProblem = checkDate(end, constraints, format)
  if (endProblem) return { field: 'end', message: endProblem }
  if (end < start) return { field: 'end', message: 'The end date is before the start date.' }
  const { minNights, maxNights, isDateDisabled, allowDisabledInside } = constraints
  const length = nightsBetween(start, end)
  if (minNights !== undefined && length < minNights) {
    return { field: 'end', message: `Choose at least ${nights(minNights)}.` }
  }
  if (maxNights !== undefined && length > maxNights) {
    return { field: 'end', message: `Choose at most ${nights(maxNights)}.` }
  }
  if (isDateDisabled && !allowDisabledInside) {
    for (let date = addDays(start, 1); date < end; date = addDays(date, 1)) {
      if (isDateDisabled(date)) {
        return { field: 'end', message: `The range includes ${format(date)}, which is unavailable.` }
      }
    }
  }
  return null
}

export type DateFormatter = (date: IsoDate) => string
type Field = keyof DateParts

export interface CalendarLocale {
  firstDay: number
  weekdays: readonly { short: string; long: string }[]
  /** For example MM/DD/YYYY. */
  pattern: string
  fieldOrder: readonly Field[]
  formatInput: DateFormatter
  formatShort: DateFormatter
  formatFull: DateFormatter
  formatMonth: DateFormatter
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null

const readWeekInfo = (locale: Intl.Locale): unknown => {
  const method: unknown = Reflect.get(locale, 'getWeekInfo')
  const info: unknown =
    typeof method === 'function' ? Reflect.apply(method, locale, []) : Reflect.get(locale, 'weekInfo')
  return isRecord(info) ? info.firstDay : undefined
}

const SUNDAY_REGIONS = new Set(
  ('AG AS AU BD BR BS BT BW BZ CA CO DM DO ET GT GU HK HN ID IL IN JM JP KE KH KR LA MH MM MO MT MX ' +
    'MZ NI NP PA PE PH PK PR PT PY SA SG SV TH TT TW UM US VE VI WS YE ZA ZW').split(' '),
)
const SATURDAY_REGIONS = new Set('AE AF BH DJ DZ EG IQ IR JO KW LY OM QA SD SY'.split(' '))

/**
 * The first day of the week, where 0 is Sunday. Browsers without `Intl.Locale` week info use the
 * CLDR regions above, and Monday (ISO 8601) for every other region.
 */
export const firstDayOfWeek = (tag: string): number => {
  const locale = new Intl.Locale(tag)
  const firstDay = readWeekInfo(locale)
  if (typeof firstDay === 'number') return firstDay % 7
  const region = locale.maximize().region ?? ''
  if (SUNDAY_REGIONS.has(region)) return 0
  return SATURDAY_REGIONS.has(region) ? 6 : 1
}

const isField = (type: string): type is Field => type === 'year' || type === 'month' || type === 'day'

const placeholders: Record<Field, string> = { year: 'YYYY', month: 'MM', day: 'DD' }

export const createCalendarLocale = (requested: string | undefined): CalendarLocale => {
  const { locale } = new Intl.DateTimeFormat(requested).resolvedOptions()
  const formatter = (options: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale, {
      ...options,
      calendar: 'gregory',
      numberingSystem: 'latn',
      timeZone: 'UTC',
    })
  const using = (options: Intl.DateTimeFormatOptions): DateFormatter => {
    const format = formatter(options)
    return (date) => format.format(toUtc(date))
  }
  const input = formatter({ year: 'numeric', month: '2-digit', day: '2-digit' })
  const parts = input.formatToParts(toUtc('2026-11-22'))
  const firstDay = firstDayOfWeek(locale)
  const short = using({ weekday: 'short' })
  const long = using({ weekday: 'long' })
  const weekStart = startOfWeek('2026-01-07', firstDay)
  return {
    firstDay,
    weekdays: Array.from({ length: 7 }, (_, index) => {
      const date = addDays(weekStart, index)
      return { short: short(date), long: long(date) }
    }),
    pattern: parts.map(({ type, value }) => (isField(type) ? placeholders[type] : value)).join(''),
    fieldOrder: parts.map(({ type }) => type).filter(isField),
    formatInput: (date) => input.format(toUtc(date)),
    formatShort: using({ year: 'numeric', month: 'short', day: 'numeric' }),
    formatFull: using({ weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }),
    formatMonth: using({ year: 'numeric', month: 'long' }),
  }
}

export type ParsedInput = { ok: true; date: IsoDate } | { ok: false; message: string }

/** Reads ISO dates in any locale, and otherwise the locale's own field order. */
export const parseInput = (text: string, locale: CalendarLocale): ParsedInput => {
  const numbers = text.match(/\d+/g) ?? []
  const separatorsOnly = /^[\d\s./\-,年月日\u200e\u200f]+$/.test(text)
  if (numbers.length !== 3 || !separatorsOnly) {
    return { ok: false, message: `Enter a date as ${locale.pattern} or YYYY-MM-DD.` }
  }
  const order: readonly Field[] =
    numbers[0]?.length === 4 ? ['year', 'month', 'day'] : locale.fieldOrder
  const read = (field: Field): string => numbers[order.indexOf(field)] ?? ''
  if (read('year').length !== 4) return { ok: false, message: 'Enter the year with four digits.' }
  const date = createDate(Number(read('year')), Number(read('month')), Number(read('day')))
  return date ? { ok: true, date } : { ok: false, message: 'That date does not exist.' }
}
