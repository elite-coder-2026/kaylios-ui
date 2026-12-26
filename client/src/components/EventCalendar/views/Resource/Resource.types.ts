import type { Resource as CalendarResource } from '../../EventCalendar.types'
import type { TimeAxisProps } from '../TimeGrid/TimeGrid.types'

export interface ResourceProps<TMeta> extends TimeAxisProps<TMeta> {
  resources: readonly CalendarResource[]
}
