import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import type { KeyboardEvent, PointerEvent, RefObject } from 'react'
import { addDays } from '../../date-range-picker/calendarModel'
import { createSpan, isSameSpan, moveSpan, resizeSpan } from '../core/dragMath'
import type { GridPoint, ResizeEdge, TimeScale } from '../core/dragMath'
import type { CalendarEntry } from '../core/entries'
import { eventDates } from '../core/eventSpans'
import { applyMoveKey, defaultTimedSpan } from '../core/moveKeys'
import { reassign } from '../core/resourceColumns'
import type { CalendarDate, CalendarView, EventSpan, Occurrence, ResourceId, Weekday } from '../EventCalendar.types'
import { useSettings } from '../state/settings'
import type { Interaction } from '../state/interaction'
import type { ScreenPoint, ScrollArea } from './autoScroll'
import { parseArea } from './gridArea'
import { isRightToLeft } from './isRightToLeft'
import { useKeyboardSession } from './useKeyboardSession'
import { usePointerSession } from './usePointerSession'
import type { PointerPress } from './usePointerSession'

interface Options<TMeta> {
  gridRef: RefObject<HTMLElement | null>
  view: CalendarView
  entries: readonly CalendarEntry<TMeta>[]
  interaction: Interaction<TMeta>
  visibleDates: readonly CalendarDate[]
  /** The resource columns in order, in views that have them. */
  resources?: readonly { id: ResourceId | null; name: string }[]
  hiddenWeekdays: readonly Weekday[]
  /** Null for views without a time axis. */
  scale: TimeScale | null
  /** Where events made with the keyboard start, in minutes after 00:00. */
  defaultMinutes: number
  /** Finds the point under the pointer. With an area, only points in that area count. */
  locate: (at: ScreenPoint, area: GridPoint['area'] | null) => GridPoint | null
  getScrollArea: () => ScrollArea | null
  onDateChange: (date: CalendarDate) => void
}

interface PointerDrag<TMeta> {
  mode: 'pointer'
  press: PointerPress
  action: 'create' | 'move' | ResizeEdge
  occurrence: Occurrence<TMeta> | null
  from: GridPoint
  /** What is on screen. The drag ends when it changes. */
  screen: string
}

interface KeyboardDrag<TMeta> {
  mode: 'keyboard'
  /** The resource column it started in. */
  from: ResourceId | null | undefined
  occurrence: Occurrence<TMeta> | null
  screen: string
}

interface DragHandlers {
  handlePointerDown: (event: PointerEvent) => void
  /** Returns whether the key started move mode. */
  handleKeyDown: (event: KeyboardEvent) => boolean
}

const NO_RESOURCES: readonly { id: ResourceId | null; name: string }[] = []
const ARROWS = ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']

/** Moving, resizing and creating events, with a pointer or with the keyboard. */
export const useDrag = <TMeta>({
  gridRef,
  view,
  entries,
  interaction,
  visibleDates,
  resources = NO_RESOURCES,
  hiddenWeekdays,
  scale,
  defaultMinutes,
  locate,
  getScrollArea,
  onDateChange,
}: Options<TMeta>): DragHandlers => {
  const { eventFormats, timeZone } = useSettings()
  const { store, limits, announce } = interaction
  const [drag, setDrag] = useState<PointerDrag<TMeta> | KeyboardDrag<TMeta> | null>(null)
  /** Set when the calendar changed under a drag and ended it. */
  const [abandoned, setAbandoned] = useState<{ message: string; hadFocus: boolean } | null>(null)
  /** The event that gets focus back if saving it moves it to another cell. */
  const refocusKey = useRef<string | null>(null)

  const findOccurrence = (key: string | undefined): Occurrence<TMeta> | null =>
    entries.find(({ occurrence }) => occurrence.key === key)?.occurrence ?? null
  const nameOf = (occurrence: Occurrence<TMeta> | null): string => occurrence?.event.title ?? 'New event'

  const describe = (span: EventSpan, resourceId: ResourceId | null | undefined): string =>
    [eventFormats.full(span), ...resources.filter(({ id }) => id === resourceId).map(({ name }) => name)].join(', ')
  /** The resources something gets by going from one column to another, or undefined when nothing changes. */
  const resourcesAt = (
    occurrence: Occurrence<TMeta> | null,
    from: ResourceId | null | undefined,
    to: ResourceId | null | undefined,
  ): ResourceId[] | undefined => {
    if (to === undefined) return undefined
    if (!occurrence) return to === null ? [] : [to]
    return from === undefined || from === to ? undefined : reassign(occurrence.event.resourceIds ?? [], from, to)
  }

  const show = (
    mode: 'pointer' | 'keyboard',
    occurrence: Occurrence<TMeta> | null,
    span: EventSpan,
    from: ResourceId | null | undefined,
    to: ResourceId | null | undefined,
  ) => {
    const current = store.get()
    if (current && current.resourceId === to && isSameSpan(current.span, span)) return
    const resourceIds = resourcesAt(occurrence, from, to)
    const problem = interaction.problemWith(occurrence, span, resourceIds)
    store.set({ mode, occurrence, span, dates: eventDates(span, timeZone), resourceId: to, resourceIds, problem })
    if (mode === 'keyboard' && current) announce([describe(span, to), problem].filter(Boolean).join('. '))
  }

  /** Focus is lost when an event that is moved with the keyboard leaves the screen. */
  const keepFocusInGrid = () => {
    if (document.activeElement !== document.body) return
    gridRef.current?.querySelector<HTMLElement>('[data-cell][tabindex="0"]')?.focus()
  }
  const end = () => {
    store.set(null)
    setDrag(null)
    if (drag?.mode === 'keyboard') keepFocusInGrid()
  }
  const cancel = () => {
    announce(`${nameOf(drag?.occurrence ?? null)}, cancelled`)
    end()
  }
  const drop = () => {
    const preview = store.get()
    const occurrence = drag?.occurrence ?? null
    if (drag?.mode === 'keyboard') refocusKey.current = occurrence?.key ?? null
    end()
    if (!preview) return
    if (occurrence && !preview.resourceIds && isSameSpan(preview.span, occurrence.event)) {
      announce(`${nameOf(occurrence)}, not changed`)
    } else if (preview.problem !== null) {
      interaction.refuse(`${nameOf(occurrence)} was not ${occurrence ? 'moved' : 'created'}. ${preview.problem}`)
    } else {
      announce(`${nameOf(occurrence)}, ${describe(preview.span, preview.resourceId)}`)
      if (occurrence) interaction.move(occurrence, preview.span, preview.resourceIds)
      else interaction.create(preview.span, preview.resourceIds)
    }
  }

  const pointerDrag = drag?.mode === 'pointer' ? drag : null
  const followPointer = (at: ScreenPoint) => {
    if (!pointerDrag) return
    const { action, occurrence, from } = pointerDrag
    const to = locate(at, action === 'move' ? null : from.area)
    if (!to) return
    if (!occurrence) {
      show('pointer', null, createSpan(from, to, scale, limits), undefined, from.resourceId)
    } else if (action === 'start' || action === 'end') {
      show('pointer', occurrence, resizeSpan(occurrence.event, action, to, scale, limits), from.resourceId, from.resourceId)
    } else {
      show('pointer', occurrence, moveSpan(occurrence.event, from, to, scale, limits), from.resourceId, to.resourceId)
    }
  }
  usePointerSession({
    press: pointerDrag?.press ?? null,
    gridRef,
    getScrollArea,
    onMove: followPointer,
    onDrop: drop,
    onCancel: cancel,
    onRelease: end,
  })

  const keyOptions = (element: Element | null) => ({
    limits,
    hiddenWeekdays,
    hasTimeAxis: scale !== null,
    isRightToLeft: element !== null && isRightToLeft(element),
    defaultMinutes,
  })
  const pressKey = (event: { key: string; shiftKey: boolean }): boolean => {
    const preview = store.get()
    if (!preview || drag?.mode !== 'keyboard') return false
    const options = keyOptions(gridRef.current)
    if (resources.length > 0 && !event.shiftKey && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) {
      const step = (event.key === 'ArrowRight') === options.isRightToLeft ? -1 : 1
      const target = resources[resources.findIndex(({ id }) => id === preview.resourceId) + step]
      if (target) show('keyboard', drag.occurrence, preview.span, drag.from, target.id)
      return true
    }
    const next = applyMoveKey(preview.span, event, options)
    if (!next) return false
    show('keyboard', drag.occurrence, next, drag.from, preview.resourceId)
    const { start } = eventDates(next, timeZone)
    if (!visibleDates.includes(start)) onDateChange(start)
    return true
  }
  useKeyboardSession({ isActive: drag?.mode === 'keyboard', onKey: pressKey, onSave: drop, onCancel: cancel })

  // A pointer drag refers to places on screen, but move mode follows the event to other dates.
  const screenOf = (mode: 'pointer' | 'keyboard'): string =>
    [view, timeZone, ...resources.map(({ id }) => id), ...(mode === 'pointer' ? [visibleDates[0], visibleDates.length] : [])].join()
  const isGone = drag?.occurrence ? !interaction.isEditable(drag.occurrence) : false
  const isStale = drag !== null && (isGone || drag.screen !== screenOf(drag.mode))
  if (isStale) {
    setDrag(null)
    setAbandoned({ hadFocus: drag.mode === 'keyboard', message: isGone ? `${nameOf(drag.occurrence)} can no longer be changed` : 'Change cancelled' })
  }
  const cleanUp = useEffectEvent(({ message, hadFocus }: { message: string; hadFocus: boolean }) => {
    store.set(null)
    announce(message)
    if (hadFocus) keepFocusInGrid()
  })
  useEffect(() => {
    if (abandoned) cleanUp(abandoned)
  }, [abandoned])
  useEffect(() => () => store.set(null), [store])

  useLayoutEffect(() => {
    const key = refocusKey.current
    if (key === null) return
    const { activeElement } = document
    if (activeElement === document.body) {
      const cards = gridRef.current?.querySelectorAll<HTMLElement>('[data-event]') ?? []
      const card = [...cards].find(({ dataset }) => dataset.event === key)
      card?.focus()
      if (card) refocusKey.current = null
    } else if (!(activeElement instanceof HTMLElement) || activeElement.dataset.event !== key) {
      refocusKey.current = null
    }
  }, [entries, gridRef])

  const handlePointerDown = ({ target, button, isPrimary, pointerId, pointerType, clientX, clientY }: PointerEvent) => {
    if (button !== 0 || !isPrimary || drag || !(target instanceof Element)) return
    const card = target.closest<HTMLElement>('[data-event]')
    // Other controls in a cell, such as "+N more", are not empty space.
    if (!card && (target.closest('button') || !target.closest('[data-cell]'))) return
    const occurrence = card ? findOccurrence(card.dataset.event) : null
    if (occurrence ? !interaction.isEditable(occurrence) : card !== null) return
    const edge = target.closest<HTMLElement>('[data-edge]')?.dataset.edge
    const origin = { x: clientX, y: clientY }
    const from = locate(origin, null)
    if (!from || (!occurrence && !interaction.canCreate(createSpan(from, from, scale, limits), resourcesAt(null, undefined, from.resourceId)))) return
    setDrag({
      mode: 'pointer',
      press: { pointerId, pointerType, origin },
      action: occurrence ? (edge === 'start' || edge === 'end' ? edge : 'move') : 'create',
      occurrence,
      from,
      screen: screenOf('pointer'),
    })
  }

  const startKeyboard = (
    occurrence: Occurrence<TMeta> | null,
    span: EventSpan,
    from: ResourceId | null | undefined,
  ) => {
    show('keyboard', occurrence, span, from, from)
    setDrag({ mode: 'keyboard', from, occurrence, screen: screenOf('keyboard') })
    announce(
      `${occurrence ? 'Moving' : 'Creating'} ${nameOf(occurrence)}, ${describe(span, from)}. ` +
        'Use the arrow keys to move, Shift and the arrow keys to resize, A to switch between all day and timed, ' +
        'Enter to save, and Escape to cancel.',
    )
  }
  const handleKeyDown = (event: KeyboardEvent): boolean => {
    if (drag || event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLElement)) return false
    const { event: key, cell, cells } = event.target.dataset
    const [area = '', date = ''] = (cell ?? cells ?? '').split(' ')[0]?.split(':') ?? []
    const { kind, column } = parseArea(area)
    const resourceId = column === null ? undefined : resources[column]?.id
    const pressed = event.key.toLowerCase()
    if (key !== undefined && pressed === 'm') {
      const occurrence = findOccurrence(key)
      if (!occurrence || !interaction.isEditable(occurrence)) return false
      event.preventDefault()
      startKeyboard(occurrence, occurrence.event, resourceId)
      return true
    }
    const isSelecting = event.shiftKey && ARROWS.includes(event.key)
    if (cell === undefined || (pressed !== 'n' && !isSelecting)) return false
    const options = keyOptions(event.target)
    const first: EventSpan =
      kind === 'time' ? defaultTimedSpan(date, options) : { kind: 'allDay', startDate: date, endDate: addDays(date, 1) }
    if (!interaction.canCreate(first, resourcesAt(null, undefined, resourceId))) return false
    event.preventDefault()
    startKeyboard(null, (isSelecting && applyMoveKey(first, event, options)) || first, resourceId)
    return true
  }

  return { handlePointerDown, handleKeyDown }
}
