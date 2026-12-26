import type { LocalDateTime } from '../../../EventCalendar/core/zonedTime'

export interface DatePickerProps {
  label: string
  /** The date and time that the fields start with, in the zone of the working calendar. */
  value: LocalDateTime
  /** Null while the fields hold something that is not a date and time. */
  onChange: (value: LocalDateTime | null) => void
  /** What is wrong with a value that can be read. */
  problem?: string
  /** Also shows errors in fields that the user is still in, as after trying to save. */
  showErrors?: boolean
}
