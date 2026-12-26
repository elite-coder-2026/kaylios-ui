import { useCallback, useSyncExternalStore } from 'react'
import { todayIn } from '../core/zonedTime'
import type { CalendarDate } from '../EventCalendar.types'
import { subscribeToMinutes } from './clock'

/** The current date in a zone. Renders again only when the date changes. */
export const useToday = (timeZone: string): CalendarDate => {
  const getToday = useCallback(() => todayIn(timeZone), [timeZone])
  return useSyncExternalStore(subscribeToMinutes, getToday)
}
