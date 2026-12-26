import type { CalendarRange } from '../../EventCalendar.types'
import type { ViewProps } from '../view.types'

export interface MonthProps<TMeta> extends ViewProps<TMeta> {
  range: CalendarRange
}
