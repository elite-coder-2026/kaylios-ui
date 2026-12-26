import { createContext } from 'react'
import type { EventSpan, Occurrence, ResourceId } from '../EventCalendar.types'
import type { DragStore } from './dragStore'
import type { Rules } from './useRules'

/** What the views need to change events: the rules, and what to do with a finished drag. */
export interface Interaction<TMeta> extends Rules<TMeta> {
  store: DragStore
  announce: (message: string) => void
  create: (span: EventSpan, resourceIds?: ResourceId[]) => void
  /** Without resources, the event keeps the ones it has. */
  move: (occurrence: Occurrence<TMeta>, span: EventSpan, resourceIds?: ResourceId[]) => void
  /** Says why something could not be done. */
  refuse: (message: string) => void
}

/** Opens the details of an occurrence beside an element. The object never changes. */
export interface CardActions {
  open: (key: string, anchor: HTMLElement) => void
}

export const CardActionsContext = createContext<CardActions>({ open: () => {} })
