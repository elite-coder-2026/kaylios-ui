import type { MonthlyRule, RecurrenceRule } from '../EventCalendar.types'
import type { CalendarFormats } from './formats'

const UNITS = { daily: 'day', weekly: 'week', monthly: 'month', yearly: 'year' } as const
const ORDINALS = { 1: 'first', 2: 'second', 3: 'third', 4: 'fourth', 5: 'fifth', last: 'last' } as const

/** Such as "on day 15" or "on the third Tuesday". */
export const describeMonthly = (on: MonthlyRule, formats: CalendarFormats): string =>
  on.type === 'dayOfMonth' ? `on day ${on.day}` : `on the ${ORDINALS[on.ordinal]} ${formats.weekday(on.weekday)}`

/** Such as "Every 2 weeks on Monday, Friday, until Jan 15, 2027". */
export const describeRecurrence = (rule: RecurrenceRule, formats: CalendarFormats): string => {
  const unit = UNITS[rule.frequency]
  const every = rule.interval === 1 ? `Every ${unit}` : `Every ${rule.interval} ${unit}s`
  const days = (): string => {
    if (rule.frequency === 'weekly') return ` on ${rule.weekdays.map(formats.weekday).join(', ')}`
    return rule.frequency === 'monthly' ? ` ${describeMonthly(rule.on, formats)}` : ''
  }
  const end = (): string => {
    if (rule.end.type === 'count') return rule.end.count === 1 ? ', once' : `, ${rule.end.count} times`
    return rule.end.type === 'until' ? `, until ${formats.date(rule.end.date)}` : ''
  }
  return `${every}${days()}${end()}`
}
