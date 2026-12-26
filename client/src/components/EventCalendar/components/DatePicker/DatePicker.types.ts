import type { CalendarDate } from '../../EventCalendar.types'

export interface DatePickerProps {
  label: string
  value: CalendarDate
  onChange: (date: CalendarDate) => void
  /** What is wrong with the value. Text that cannot be read is reported before this. */
  problem?: string
}
