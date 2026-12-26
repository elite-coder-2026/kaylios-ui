import { use, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { ThemeContext, ThemeProvider } from 'styled-components'
import { parseIso } from '../date-range-picker/calendarModel'
import { EventPanels } from './components/EventPanels/EventPanels'
import { LiveRegion } from './components/LiveRegion/LiveRegion'
import { Notices } from './components/Notices/Notices'
import type { Notice } from './components/Notices/Notices.types'
import { StatusMessage } from './components/StatusMessage/StatusMessage'
import { Toolbar } from './components/Toolbar/Toolbar'
import { convertToTimed } from './core/dragMath'
import { createEntries } from './core/entries'
import { eventDates } from './core/eventSpans'
import { createEventFormats } from './core/formats'
import { visibleDates } from './core/navigation'
import { datesBetween, visibleRange } from './core/ranges'
import { createExpander, locateOccurrence } from './core/recurrence'
import { validateEvents } from './core/validateEvents'
import { localToInstant, todayIn } from './core/zonedTime'
import * as S from './EventCalendar.styles'
import type { CalendarDate, CalendarView, EventCalendarProps, EventId, OccurrenceKey, Resource, Weekday } from './EventCalendar.types'
import { useToday } from './hooks/useToday'
import { createAnnouncer } from './state/announcer'
import { createDragStore, DragContext } from './state/dragStore'
import { CardActionsContext } from './state/interaction'
import type { CardActions } from './state/interaction'
import { selectFirstWeekday, VIEW_LABELS } from './state/selectors'
import { createLocaleSettings, findPropProblems, resolveDayHours, resolveSlotMinutes, resolveTimeZone, SettingsContext } from './state/settings'
import type { CalendarSettings } from './state/settings'
import { useNavigation } from './state/useNavigation'
import { useRules } from './state/useRules'
import { useSaveQueue } from './state/useSaveQueue'
import { useWorkflow } from './state/useWorkflow'
import { lightTheme } from './theme/lightTheme'
import { Agenda } from './views/Agenda/Agenda'
import { Month } from './views/Month/Month'
import { Resource as ResourceView } from './views/Resource/Resource'
import { TimeGrid } from './views/TimeGrid/TimeGrid'
import type { TimeGridHandle } from './views/TimeGrid/TimeGrid.types'

const VIEWS: readonly CalendarView[] = ['month', 'week', 'day', 'agenda']
const VIEWS_WITH_RESOURCES: readonly CalendarView[] = [...VIEWS, 'resource']
const NO_RESOURCES: readonly Resource[] = []
/** When a new event starts, unless a time was picked. */
const NEW_EVENT_MINUTES = 9 * 60
const NO_WEEKDAYS: readonly Weekday[] = []

const warn = (problem: string): void => {
  if (import.meta.env.DEV) console.warn(`EventCalendar: ${problem}`)
}

const parseClock = (time: string): number | null => {
  const [, hours, minutes] = /^(\d{1,2}):(\d{2})$/.exec(time) ?? []
  const total = Number(hours) * 60 + Number(minutes)
  return Number(minutes) < 60 && total <= 1440 ? total : null
}

export const EventCalendar = <TMeta,>({
  events,
  resources = NO_RESOURCES,
  isLoading = false,
  error = null,
  onRetry,
  view: controlledView,
  defaultView,
  onViewChange,
  availableViews = resources.length > 0 ? VIEWS_WITH_RESOURCES : VIEWS,
  date: controlledDate,
  defaultDate,
  onDateChange,
  onRangeChange,
  timeZone: requestedZone,
  locale,
  weekStartsOn: requestedWeekStart,
  dayStartHour,
  dayEndHour,
  businessHours,
  hiddenWeekdays = NO_WEEKDAYS,
  slotMinutes,
  readOnly,
  allowOverlap = true,
  minDurationMinutes,
  maxDurationMinutes,
  canCreate,
  canChange,
  onEventCreate,
  onEventUpdate,
  onEventDelete,
  renderEvent,
  renderEventDetails,
  renderEditorFields,
  renderToolbar,
  ref,
}: EventCalendarProps<TMeta>) => {
  const hostTheme = use(ThemeContext)
  const theme = useMemo(
    () => ({ ...hostTheme, eventCalendar: hostTheme?.eventCalendar ?? lightTheme }),
    [hostTheme],
  )

  const problems = findPropProblems({
    locale,
    timeZone: requestedZone,
    date: controlledDate,
    defaultDate,
    dayStartHour,
    dayEndHour,
    slotMinutes,
  }).join('; ')
  useEffect(() => {
    if (problems) warn(problems)
  }, [problems])

  const timeZone = useMemo(() => resolveTimeZone(requestedZone), [requestedZone])
  const localeSettings = useMemo(() => createLocaleSettings(locale), [locale])
  const weekStartsOn = selectFirstWeekday(localeSettings.dates, requestedWeekStart)
  const today = useToday(timeZone)
  const settings = useMemo<CalendarSettings>(
    () => ({
      ...localeSettings,
      timeZone,
      eventFormats: createEventFormats(localeSettings.locale, timeZone),
      weekStartsOn,
      today,
    }),
    [localeSettings, timeZone, weekStartsOn, today],
  )

  const [{ view, date }, navigate] = useNavigation({
    view: controlledView,
    defaultView,
    onViewChange,
    date: controlledDate,
    defaultDate,
    onDateChange,
    availableViews,
    timeZone,
  })
  const range = useMemo(
    () => visibleRange({ view, date, weekStartsOn, timeZone }),
    [view, date, weekStartsOn, timeZone],
  )
  const dates = useMemo(() => {
    const all = datesBetween(range.startDate, range.endDate)
    // A single day is shown even on a hidden weekday, because it was asked for by date.
    return all.length > 1 ? visibleDates(all, hiddenWeekdays) : all
  }, [range, hiddenWeekdays])
  const { dayStart, dayEnd } = resolveDayHours(dayStartHour, dayEndHour)
  const title = localeSettings.formats.title(view, date, range)

  const [expand] = useState(() => createExpander<TMeta>())
  const checked = useMemo(() => validateEvents(events), [events])
  const skipped = checked.problems.map(({ eventId, message }) => `skipped event "${eventId}": ${message}`).join('\n')
  useEffect(() => {
    if (skipped) warn(skipped)
  }, [skipped])
  const [announcer] = useState(createAnnouncer)
  const queue = useSaveQueue({
    events: checked.events,
    announce: announcer.announce,
    onEventCreate,
    onEventUpdate,
    onEventDelete,
  })
  const { events: shownEvents, newIds, pendingIds, failures } = queue
  const entries = useMemo(
    () => createEntries(expand(shownEvents, range), timeZone, pendingIds),
    [expand, shownEvents, range, timeZone, pendingIds],
  )
  const eventIds = useMemo(() => new Set(shownEvents.map(({ id }) => id)), [shownEvents])
  const people = useMemo(
    () => [...new Map(shownEvents.flatMap(({ attendees = [] }) => attendees.map((person) => [person.id, person]))).values()],
    [shownEvents],
  )

  const reportedRange = useRef('')
  useEffect(() => {
    const id = [range.startDate, range.endDate, range.start, range.end].join()
    if (reportedRange.current === id) return
    reportedRange.current = id
    onRangeChange?.(range)
  }, [range, onRangeChange])

  const heading = `${VIEW_LABELS[view]} view, ${title}`
  const announcedHeading = useRef(heading)
  useEffect(() => {
    if (announcedHeading.current === heading) return
    announcedHeading.current = heading
    announcer.announce(heading)
  }, [announcer, heading])

  const status = error ?? (isLoading ? 'Loading events' : null)
  useEffect(() => {
    if (status !== null) announcer.announce(status)
  }, [announcer, status])

  const rules = useRules({
    entries,
    eventIds,
    newIds,
    timeZone,
    slotMinutes: resolveSlotMinutes(slotMinutes),
    readOnly,
    allowOverlap,
    minDurationMinutes,
    maxDurationMinutes,
    canCreate,
    canChange,
    onEventCreate,
    onEventUpdate,
    onEventDelete,
  })
  const workflow = useWorkflow({
    events: shownEvents,
    people,
    resources,
    rules,
    allowOverlap,
    settings,
    queue,
    announce: announcer.announce,
  })
  const [store] = useState(createDragStore)
  const interaction = {
    ...rules,
    store,
    announce: announcer.announce,
    create: workflow.create,
    move: workflow.move,
    refuse: workflow.refuse,
  }
  const createNew =
    onEventCreate && !readOnly
      ? () => workflow.create(convertToTimed(localToInstant({ date, minutes: NEW_EVENT_MINUTES }, timeZone), rules.limits))
      : null

  // The cards get one function that never changes, so that they do not render when anything else does.
  const openCard = useRef<CardActions['open']>(() => {})
  useLayoutEffect(() => {
    openCard.current = (key, anchor) => {
      const entry = entries.find(({ occurrence }) => occurrence.key === key)
      if (entry) workflow.toggleDetails(entry.occurrence, anchor)
    }
  })
  const [cardActions] = useState<CardActions>(() => ({ open: (key, anchor) => openCard.current(key, anchor) }))

  const rootRef = useRef<HTMLElement>(null)
  const timeGridRef = useRef<TimeGridHandle>(null)
  const goToDate = useCallback(
    (next: CalendarDate) => {
      if (parseIso(next) === null) warn(`expected a real date as YYYY-MM-DD, got "${next}"`)
      else navigate({ type: 'goToDate', date: next })
    },
    [navigate],
  )
  const actions = useMemo(
    () => ({
      goToDate,
      goToToday: () => goToDate(todayIn(timeZone)),
      next: () => navigate({ type: 'step', direction: 1, hiddenWeekdays }),
      previous: () => navigate({ type: 'step', direction: -1, hiddenWeekdays }),
    }),
    [goToDate, navigate, timeZone, hiddenWeekdays],
  )
  const findEvent = (eventId: EventId, occurrenceKey: OccurrenceKey | undefined) => {
    const event = shownEvents.find(({ id }) => id === eventId)
    const occurrence = event ? locateOccurrence(event, occurrenceKey ?? null) : null
    if (!occurrence) warn(`there is no event "${eventId}"${occurrenceKey === undefined ? '' : ` at ${occurrenceKey}`}`)
    return occurrence
  }
  useImperativeHandle(
    ref,
    () => ({
      ...actions,
      scrollToTime: (time) => {
        const minutes = parseClock(time)
        if (minutes === null) warn(`expected a time as HH:mm, got "${time}"`)
        else timeGridRef.current?.scrollToTime(minutes)
      },
      openEvent: (eventId, occurrenceKey) => {
        const occurrence = findEvent(eventId, occurrenceKey)
        if (!occurrence) return
        goToDate(eventDates(occurrence.event, timeZone).start)
        workflow.toggleDetails(occurrence, null)
      },
      openEditor: (target) => {
        if (target && 'eventId' in target) {
          const occurrence = findEvent(target.eventId, target.occurrenceKey)
          if (occurrence && rules.isEditable(occurrence)) workflow.edit(occurrence)
          else if (occurrence) warn(`event "${target.eventId}" cannot be edited`)
        } else if (!createNew) {
          warn('events cannot be created here')
        } else if (target) {
          workflow.create(target)
        } else {
          createNew()
        }
      },
    }),
  )

  const toolbarProps = {
    title,
    view,
    availableViews,
    date,
    onViewChange: (next: CalendarView) => navigate({ type: 'showView', view: next }),
    onDateChange: actions.goToDate,
    onCreate: createNew,
    onToday: actions.goToToday,
    onNext: actions.next,
    onPrevious: actions.previous,
  }

  const notices: Notice[] = [
    ...(workflow.refusal === null
      ? []
      : [{ id: 'refusal', message: workflow.refusal, onRetry: null, onDismiss: workflow.dismissRefusal }]),
    ...failures.map(({ id, operation: { type, title: name }, reason }) => ({
      id: String(id),
      message:
        reason === 'gone'
          ? `The change to “${name}” was lost, because the event no longer exists.`
          : `“${name}” could not be ${type === 'delete' ? 'deleted' : 'saved'}. The change was undone.`,
      onRetry: reason === 'gone' ? null : () => queue.retry(id),
      onDismiss: () => queue.dismiss(id),
    })),
  ]

  const viewProps = { view, date, title, entries, hiddenWeekdays, interaction, onDateChange: actions.goToDate, renderEvent }
  const axisProps = { ...viewProps, ref: timeGridRef, dayStart, dayEnd, businessHours }

  return (
    <ThemeProvider theme={theme}>
      <SettingsContext value={settings}>
        <S.Root ref={rootRef} aria-label="Calendar" aria-busy={isLoading}>
          {renderToolbar ? renderToolbar(toolbarProps) : <Toolbar {...toolbarProps} />}
          <StatusMessage isLoading={isLoading} error={error} onRetry={onRetry} />
          <Notices notices={notices} />
          <CardActionsContext value={cardActions}>
          <DragContext value={store}>
            {view === 'month' && <Month {...viewProps} range={range} />}
            {(view === 'week' || view === 'day') && <TimeGrid {...axisProps} dates={dates} />}
            {view === 'resource' && <ResourceView {...axisProps} resources={resources} />}
            {view === 'agenda' && (
              <Agenda {...viewProps} range={range} openKey={workflow.details?.occurrence?.key ?? null} />
            )}
          </DragContext>
          </CardActionsContext>
          <EventPanels
            workflow={workflow}
            rules={rules}
            events={shownEvents}
            resources={resources}
            people={people}
            rootRef={rootRef}
            renderEventDetails={renderEventDetails}
            renderEditorFields={renderEditorFields}
          />
          {/* Below the view, so that moving between empty and full periods does not shift the page. */}
          {entries.length === 0 && status === null && <S.EmptyNote>No events in this period.</S.EmptyNote>}
          <LiveRegion announcer={announcer} />
        </S.Root>
      </SettingsContext>
    </ThemeProvider>
  )
}
