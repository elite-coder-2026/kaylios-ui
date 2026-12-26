import type { AgendaRow } from '../../core/agendaRows'
import type { CalendarRange, EventCalendarProps } from '../../EventCalendar.types'
import type { ViewProps } from '../view.types'

export interface AgendaProps<TMeta> extends Omit<ViewProps<TMeta>, 'interaction' | 'hiddenWeekdays'> {
  range: CalendarRange
  /** The key of the occurrence whose details are open. It stays rendered wherever the list is scrolled to. */
  openKey: string | null
}

export interface AgendaItemProps<TMeta> {
  row: AgendaRow<TMeta>
  index: number
  setSize: number
  /** The distance from the start of the list. */
  top: number
  /** The only event in the tab order. */
  isActive: boolean
  observe: (element: HTMLElement) => () => void
  renderEvent: EventCalendarProps<TMeta>['renderEvent']
}
