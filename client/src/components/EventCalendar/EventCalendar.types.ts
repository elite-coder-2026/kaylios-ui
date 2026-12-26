import type { ReactNode, Ref } from 'react'

export type EventId = string
export type ResourceId = string

/** A calendar date as `YYYY-MM-DD`. It has no time zone and is never converted through one. */
export type CalendarDate = string
/** An ISO 8601 instant in UTC, such as `2026-03-08T08:00:00.000Z`. */
export type IsoInstant = string

/** 0 is Sunday and 6 is Saturday. */
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6

export type CalendarView = 'month' | 'week' | 'day' | 'agenda' | 'resource'

export interface Attendee {
  id: string
  name: string
  email?: string
  status: 'pending' | 'accepted' | 'tentative' | 'declined'
}

export interface Resource {
  id: ResourceId
  name: string
  color?: string
}

/** The fields that timed and all-day events share, apart from the id. */
export interface EventDetails<TMeta = unknown> {
  title: string
  description?: string
  location?: string
  /** Any CSS color. Drawn as a stripe beside the text, never behind it. */
  color?: string
  resourceIds?: ResourceId[]
  attendees?: Attendee[]
  readOnly?: boolean
  meta?: TMeta
}

export interface EventBase<TMeta = unknown> extends EventDetails<TMeta> {
  id: EventId
}

export interface TimedSpan {
  kind: 'timed'
  start: IsoInstant
  /** Exclusive. */
  end: IsoInstant
  /** The IANA zone the event was created in. */
  timeZone: string
}

export interface AllDaySpan {
  kind: 'allDay'
  startDate: CalendarDate
  /** Exclusive. */
  endDate: CalendarDate
}

/**
 * The original start of an occurrence, which identifies it even after it is moved: a UTC instant
 * for a timed series, and a calendar date for an all-day series.
 */
export type OccurrenceKey = IsoInstant | CalendarDate

export type RecurrenceEnd =
  | { type: 'never' }
  /** Excluded occurrences still use up the count. */
  | { type: 'count'; count: number }
  /** Inclusive, and read in the event's own time zone. */
  | { type: 'until'; date: CalendarDate }

export type MonthlyRule =
  | { type: 'dayOfMonth'; day: number }
  | { type: 'weekday'; ordinal: 1 | 2 | 3 | 4 | 5 | 'last'; weekday: Weekday }

export type EventSpan = TimedSpan | AllDaySpan

export interface OccurrenceOverride<TMeta = unknown> {
  /** Fields that differ from the series. A field set to `undefined` is cleared. */
  details?: Partial<EventDetails<TMeta>>
  /** The occurrence's own time. It may change between timed and all-day. */
  span?: EventSpan
}

/**
 * When an event repeats. The event's start gives the time of day and the earliest date, and only
 * dates that match the rule are occurrences.
 */
export type RecurrenceRule = {
  /** Repeat every `interval` days, weeks, months or years. A whole number from 1 to 9999. */
  interval: number
  end: RecurrenceEnd
} & (
  | { frequency: 'daily' }
  /** Weeks run from Monday, as in iCalendar. This matters only when the interval is above 1. */
  | { frequency: 'weekly'; weekdays: Weekday[] }
  /** Months without the requested day are skipped. */
  | { frequency: 'monthly'; on: MonthlyRule }
  /** On the month and day of the event's start. February 29 occurs in leap years only. */
  | { frequency: 'yearly' }
)

export type Recurrence<TMeta = unknown> = RecurrenceRule & {
  /** Occurrences that do not take place. They win over an override with the same key. */
  excluded?: OccurrenceKey[]
  overrides?: Record<OccurrenceKey, OccurrenceOverride<TMeta>>
}

/** Which occurrences of a recurring event a change applies to. */
export type RecurrenceScope = 'one' | 'following' | 'all'

/** Only the parts of an event that change. */
export interface EventPatch<TMeta = unknown> {
  details?: Partial<EventDetails<TMeta>>
  /** The new time of the occurrence being edited, not of the whole series. */
  span?: EventSpan
  /** Null stops the event from repeating. */
  recurrence?: RecurrenceRule | null
}

export interface TimedEvent<TMeta = unknown> extends EventBase<TMeta>, TimedSpan {
  recurrence?: Recurrence<TMeta>
}

export interface AllDayEvent<TMeta = unknown> extends EventBase<TMeta>, AllDaySpan {
  recurrence?: Recurrence<TMeta>
}

export type CalendarEvent<TMeta = unknown> = TimedEvent<TMeta> | AllDayEvent<TMeta>

/** The dates on screen, and the instants at which they begin and end in the shown time zone. */
export interface CalendarRange {
  startDate: CalendarDate
  /** Exclusive. */
  endDate: CalendarDate
  start: IsoInstant
  /** Exclusive. */
  end: IsoInstant
}

/** An event that has not been given an id yet. */
export type EventDraft<TMeta = unknown> =
  | Omit<TimedEvent<TMeta>, 'id'>
  | Omit<AllDayEvent<TMeta>, 'id'>

/** One appearance of an event: the event itself, or one occurrence of a recurring event. */
export interface Occurrence<TMeta = unknown> {
  /** Unique among all occurrences of all events. */
  key: string
  /** Null for an event that does not repeat. */
  occurrenceKey: OccurrenceKey | null
  /** The event as it was passed in. */
  source: CalendarEvent<TMeta>
  /** The event at this occurrence's own time, with its overrides applied and no recurrence. */
  event: CalendarEvent<TMeta>
}

/** A change to an event. `updated` is ready to save, and the rest tells what was asked for. */
export interface EventChange<TMeta = unknown> {
  /** The event as it was passed in. */
  event: CalendarEvent<TMeta>
  /** Which occurrence was edited, and what the edit applies to. Null for events that do not repeat. */
  occurrenceKey: OccurrenceKey | null
  scope: RecurrenceScope | null
  /** Only what changed. */
  patch: EventPatch<TMeta>
  /** The whole event with the change applied. */
  updated: CalendarEvent<TMeta>
  /** A new series to save as well, when "this and following" splits one in two. */
  created: EventDraft<TMeta> | null
}

/** What to delete. */
export interface EventDeletion<TMeta = unknown> {
  /** The event as it was passed in. */
  event: CalendarEvent<TMeta>
  /** Which occurrence was picked, and what is deleted. Null for events that do not repeat. */
  occurrenceKey: OccurrenceKey | null
  scope: RecurrenceScope | null
  /** What remains of a series, ready to save. Null when the whole event goes. */
  updated: CalendarEvent<TMeta> | null
}

export interface ToolbarProps {
  /** Describes the dates on screen, such as "January 2026". */
  title: string
  view: CalendarView
  availableViews: readonly CalendarView[]
  date: CalendarDate
  onViewChange: (view: CalendarView) => void
  onDateChange: (date: CalendarDate) => void
  /** Opens the editor for a new event. Null when events cannot be created. */
  onCreate: (() => void) | null
  onToday: () => void
  onNext: () => void
  onPrevious: () => void
}

export interface BusinessHours {
  weekdays: Weekday[]
  /** Hours after midnight. Fractions are allowed, so 9.5 is 9:30. */
  startHour: number
  endHour: number
}

export interface EventRenderProps<TMeta = unknown> {
  event: CalendarEvent<TMeta>
  occurrence: Occurrence<TMeta>
  view: CalendarView
  hasConflict: boolean
  /** Whether a change to it is still being saved. */
  isPending: boolean
}

export interface EventDetailsProps<TMeta = unknown> {
  event: CalendarEvent<TMeta>
  occurrence: Occurrence<TMeta>
  onClose: () => void
}

export interface EditorFieldsProps<TMeta = unknown> {
  /** The event being edited, or null for a new one. */
  event: CalendarEvent<TMeta> | null
  meta: TMeta | undefined
  onMetaChange: (meta: TMeta | undefined) => void
}

export interface EventCalendarHandle {
  goToDate: (date: CalendarDate) => void
  goToToday: () => void
  next: () => void
  previous: () => void
  /** Scrolls a time such as `08:30` to the top. Does nothing in views without a time axis. */
  scrollToTime: (time: string) => void
  /** Goes to an event and opens its details. A repeating event opens at its first occurrence by default. */
  openEvent: (eventId: EventId, occurrenceKey?: OccurrenceKey) => void
  /** Opens the editor for an existing event, or for a new one at a given or default time. */
  openEditor: (target?: EventSpan | { eventId: EventId; occurrenceKey?: OccurrenceKey }) => void
}

export interface EventCalendarProps<TMeta = unknown> {
  /**
   * The saved events. They are treated as immutable: pass a new object for an event that changed.
   * Events that cannot be shown are skipped, with a warning in development.
   */
  events: readonly CalendarEvent<TMeta>[]
  /** The rooms, equipment or people that events can be assigned to. */
  resources?: readonly Resource[]
  isLoading?: boolean
  /** Shown above the calendar, which keeps showing the events it has. */
  error?: string | null
  /** Adds a retry button to the error. */
  onRetry?: () => void
  /** Controls the view. Use `defaultView` to let the calendar keep it. */
  view?: CalendarView
  defaultView?: CalendarView
  onViewChange?: (view: CalendarView) => void
  /** The views offered in the toolbar. Default all, but the resource view only when there are `resources`. */
  availableViews?: readonly CalendarView[]
  /** Controls the date. Use `defaultDate` to let the calendar keep it. */
  date?: CalendarDate
  /** Default today. */
  defaultDate?: CalendarDate
  onDateChange?: (date: CalendarDate) => void
  /** Called with the first range on mount, and then only when the visible range changes. */
  onRangeChange?: (range: CalendarRange) => void
  /** The IANA zone everything is shown in. Defaults to the browser's zone. */
  timeZone?: string
  /** A BCP 47 tag for dates and times. Defaults to the browser's locale. */
  locale?: string
  /** Defaults to the custom of the locale. */
  weekStartsOn?: Weekday
  /** The first and last visible hours in views with a time axis, from 0 to 24. */
  dayStartHour?: number
  dayEndHour?: number
  /** Hours that are not listed are shaded in views with a time axis. */
  businessHours?: readonly BusinessHours[]
  /** The step that dragging snaps to in views with a time axis. Default 15. */
  slotMinutes?: number
  /** Turns off every way to change events. */
  readOnly?: boolean
  /**
   * Whether events may share a resource or an attendee at the same time. Default true. When false,
   * such changes are refused. Attendees who declined do not count. A series is checked for a year ahead. Only events in `events` can be
   * checked, so the server has to enforce this too.
   */
  allowOverlap?: boolean
  /** The shortest timed event that can be made. Default `slotMinutes`. */
  minDurationMinutes?: number
  /** The longest timed event that can be made. Default no limit. */
  maxDurationMinutes?: number
  /** Whether an event may be created at this time, with these resources. */
  canCreate?: (span: EventSpan, resourceIds: readonly ResourceId[]) => boolean
  /**
   * Whether an event may be given this time and these resources. It is also asked with the ones the
   * event has now, and then `false` means that the event cannot be changed at all.
   */
  canChange?: (event: CalendarEvent<TMeta>, span: EventSpan, resourceIds: readonly ResourceId[]) => boolean
  /**
   * Saves a new event. Without it, events cannot be created.
   *
   * This and the two below show the change at once and drop their own copy when the promise
   * resolves, so update `events` before it does. Reject the promise if the save fails: the change is
   * then undone, and the user can try again. Saves of one event never overlap.
   */
  onEventCreate?: (draft: EventDraft<TMeta>) => Promise<void>
  /** Saves a change. Without it, events cannot be changed. Save `created` too when it is not null. */
  onEventUpdate?: (change: EventChange<TMeta>) => Promise<void>
  /** Deletes an event, or saves `updated` when only part of a series goes. */
  onEventDelete?: (deletion: EventDeletion<TMeta>) => Promise<void>
  /** Left out of the month and week views, and skipped when moving by day. */
  hiddenWeekdays?: readonly Weekday[]
  /** Replaces the content of event cards. Their accessible name stays the same. */
  renderEvent?: (props: EventRenderProps<TMeta>) => ReactNode
  /** Replaces what the details popover shows between its title and its buttons. */
  renderEventDetails?: (props: EventDetailsProps<TMeta>) => ReactNode
  /** Adds fields for `meta` to the end of the editor. */
  renderEditorFields?: (props: EditorFieldsProps<TMeta>) => ReactNode
  /** Replaces the toolbar. */
  renderToolbar?: (props: ToolbarProps) => ReactNode
  ref?: Ref<EventCalendarHandle>
}
