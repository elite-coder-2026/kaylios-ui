import { createContext, use, useSyncExternalStore } from 'react'
import type { Span } from '../core/ranges'
import type { CalendarDate, EventSpan, Occurrence, ResourceId } from '../EventCalendar.types'

/** Where the event being dragged would end up. */
export interface DragPreview {
  mode: 'pointer' | 'keyboard'
  /** Null while creating an event. */
  occurrence: Occurrence | null
  span: EventSpan
  /** The dates that the span touches in the shown time zone. */
  dates: Span<CalendarDate>
  /** The resource column it is over, in views that have them. */
  resourceId: ResourceId | null | undefined
  /** The resources it would have. Undefined when they do not change. */
  resourceIds: ResourceId[] | undefined
  /** Why it cannot be dropped here, or null when it can. */
  problem: string | null
}

export interface DragStore {
  get: () => DragPreview | null
  set: (preview: DragPreview | null) => void
  subscribe: (onChange: () => void) => () => void
}

/** Holds the drag outside React state, so that only the events and days it touches render again. */
export const createDragStore = (): DragStore => {
  const listeners = new Set<() => void>()
  let current: DragPreview | null = null
  return {
    get: () => current,
    set: (preview) => {
      if (preview === current) return
      current = preview
      for (const listener of listeners) listener()
    },
    subscribe: (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}

/** The default store stays empty, for cards that are shown outside a calendar. */
export const DragContext = createContext<DragStore>(createDragStore())

export const useIsDragged = (key: string): boolean => {
  const store = use(DragContext)
  return useSyncExternalStore(store.subscribe, () => store.get()?.occurrence?.key === key)
}

/** The preview while it matters to the caller, and null otherwise. */
export const usePreview = (isRelevant: (preview: DragPreview) => boolean): DragPreview | null => {
  const store = use(DragContext)
  return useSyncExternalStore(store.subscribe, () => {
    const preview = store.get()
    return preview && isRelevant(preview) ? preview : null
  })
}
