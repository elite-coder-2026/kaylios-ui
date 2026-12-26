import { stepDate } from '../core/navigation'
import type { CalendarDate, CalendarView, Weekday } from '../EventCalendar.types'

export interface Position {
  view: CalendarView
  date: CalendarDate
}

export type NavigationAction =
  | { type: 'goToDate'; date: CalendarDate }
  | { type: 'showView'; view: CalendarView }
  | { type: 'step'; direction: 1 | -1; hiddenWeekdays: readonly Weekday[] }

export const navigationReducer = (position: Position, action: NavigationAction): Position => {
  switch (action.type) {
    case 'goToDate':
      return { ...position, date: action.date }
    case 'showView':
      return { ...position, view: action.view }
    case 'step':
      return { ...position, date: stepDate(position.view, position.date, action.direction, action.hiddenWeekdays) }
  }
}
