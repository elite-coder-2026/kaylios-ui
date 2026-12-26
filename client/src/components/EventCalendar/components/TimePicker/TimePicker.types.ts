export interface TimePickerProps {
  label: string
  /** Wall-clock minutes after 00:00. */
  value: number
  onChange: (minutes: number) => void
  /** The distance between suggested times. Any other time can still be typed. */
  stepMinutes: number
  /** What is wrong with the value. Text that cannot be read is reported before this. */
  problem?: string
}
