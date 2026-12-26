import type { RefObject } from 'react'
import type { Attendee, CalendarEvent, EventCalendarProps, Occurrence, Resource } from '../../EventCalendar.types'
import type { Rules } from '../../state/useRules'
import type { Workflow } from '../../state/useWorkflow'

export interface EventPanelsProps<TMeta>
  extends Pick<EventCalendarProps<TMeta>, 'renderEventDetails' | 'renderEditorFields'> {
  workflow: Workflow<TMeta>
  rules: Rules<TMeta>
  events: readonly CalendarEvent<TMeta>[]
  resources: readonly Resource[]
  people: readonly Attendee[]
  /** The calendar, where the cards are looked up. */
  rootRef: RefObject<HTMLElement | null>
}

export interface DetailsPanelProps<TMeta> extends EventPanelsProps<TMeta> {
  occurrence: Occurrence<TMeta>
  anchor: HTMLElement | null
}
