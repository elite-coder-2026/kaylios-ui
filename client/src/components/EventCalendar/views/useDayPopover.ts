import { useState } from 'react'
import type { CalendarDate } from '../EventCalendar.types'

interface OpenDay {
  date: CalendarDate
  anchor: HTMLElement
}

/** Remembers which day's "+N more" popover is open. Pressing its button again closes it. */
export const useDayPopover = () => {
  const [openDay, setOpenDay] = useState<OpenDay | null>(null)
  return {
    openDay,
    toggleDay: (date: CalendarDate, anchor: HTMLElement) =>
      setOpenDay(openDay?.date === date ? null : { date, anchor }),
    closeDay: () => setOpenDay(null),
  }
}
