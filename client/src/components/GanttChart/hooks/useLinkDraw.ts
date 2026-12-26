import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { ScreenPoint } from '../../EventCalendar/hooks/autoScroll'
import { usePointerSession } from '../../EventCalendar/hooks/usePointerSession'
import type { PointerPress } from '../../EventCalendar/hooks/usePointerSession'
import type { ProjectData, Schedule } from '../engine/schedule.ts'
import type { TaskId } from '../engine/types.ts'
import type { Command } from '../state/commands'
import type { Outcome, PreviewResult } from '../state/ganttStore'
import { addLink } from '../state/linkCommands'
import type { TreeRow } from '../state/tree'
import { edgesOf, sideAt, typeBetween } from '../timeline/linkRouting'
import type { BarSide, Point } from '../timeline/linkRouting'
import { HEADER_HEIGHT, ROW_HEIGHT, SCROLLBAR_HEIGHT } from '../timeline/metrics'
import type { TimeScale } from '../timeline/timeScale'
import { paneOffset } from './paneOffset'

export interface BarEnd {
  id: TaskId
  side: BarSide
}

/** A link that is being drawn. */
export interface LinkDraft {
  from: BarEnd
  /** Where the pointer is on the timeline. */
  at: Point
  /** The end of a bar under the pointer. */
  to: BarEnd | null
  /** Why the two cannot be linked, or null. */
  refusal: string | null
}

interface Options {
  rows: readonly TreeRow[]
  data: ProjectData
  schedule: Schedule | null
  canEdit: boolean
  root: HTMLElement | null
  /** The element with the rows. */
  body: HTMLElement | null
  scroller: HTMLElement | null
  scrollbarRef: RefObject<HTMLElement | null>
  scale: TimeScale
  /** The pixel at the start of the pane. */
  x: number
  onPreview: (command: Command) => PreviewResult
  onEdit: (command: Command) => Outcome
  onRefuse: (reason: string) => void
  announce: (message: string) => void
}

interface Press extends PointerPress {
  from: BarEnd
}

/** Draws a link from one end of a bar to an end of another one. The two ends decide its type. */
export const useLinkDraw = ({
  rows,
  data,
  schedule,
  canEdit,
  root,
  body,
  scroller,
  scrollbarRef,
  scale,
  x,
  onPreview,
  onEdit,
  onRefuse,
  announce,
}: Options) => {
  const [press, setPress] = useState<Press | null>(null)
  /** The pointer, from the start of the pane and the top of the rows. Null until the press becomes a drag. */
  const [offset, setOffset] = useState<Point | null>(null)
  const [abandoned, setAbandoned] = useState<{ message: string } | null>(null)
  const lastPoint = useRef<ScreenPoint | null>(null)
  const rootRef = useMemo(() => ({ current: root }), [root])

  const offsetOf = (point: ScreenPoint): Point | null => {
    if (!root || !body || !scroller) return null
    const isOverHeader = point.y < scroller.getBoundingClientRect().top + HEADER_HEIGHT
    return { x: paneOffset(root, point.x), y: isOverHeader ? -1 : point.y - body.getBoundingClientRect().top }
  }
  const findEnd = (from: BarEnd, place: Point): BarEnd | null => {
    const task = rows[Math.floor(place.y / ROW_HEIGHT)]?.task
    const entry = task && schedule?.tasks.get(task.id)
    if (!entry) return null
    const side = sideAt(edgesOf(scale, task.kind, entry), x + place.x)
    // Where the drag began is not a place to drop yet.
    return side === null || (task.id === from.id && side === from.side) ? null : { id: task.id, side }
  }
  const commandFor = (from: BarEnd, to: BarEnd): Command => addLink({ fromId: from.id, toId: to.id, type: typeBetween(from.side, to.side) })

  const stop = (): void => {
    lastPoint.current = null
    setPress(null)
    setOffset(null)
  }
  const move = (point: ScreenPoint): void => {
    lastPoint.current = point
    setOffset(offsetOf(point))
  }

  usePointerSession({
    press,
    gridRef: rootRef,
    getScrollArea: () => {
      const point = lastPoint.current
      if (!root || !scroller || !scrollbarRef.current || !point) return null
      const { left, right } = root.getBoundingClientRect()
      const { top, bottom } = scroller.getBoundingClientRect()
      const area = { left, right, top: top + HEADER_HEIGHT, bottom: bottom - SCROLLBAR_HEIGHT }
      // Dates and rows scroll in different elements. The nearest edge decides.
      const isSideways = Math.min(point.x - left, right - point.x) < Math.min(point.y - area.top, area.bottom - point.y)
      return isSideways
        ? { ...area, element: scrollbarRef.current, top: Number.NEGATIVE_INFINITY, bottom: Number.POSITIVE_INFINITY }
        : { ...area, element: scroller, left: Number.NEGATIVE_INFINITY, right: Number.POSITIVE_INFINITY }
    },
    onMove: move,
    onDrop: () => {
      // From the last point, because the last move may not have been rendered yet.
      const place = lastPoint.current && offsetOf(lastPoint.current)
      const to = press && place && findEnd(press.from, place)
      const outcome = press && to && onEdit(commandFor(press.from, to))
      stop()
      if (outcome && !outcome.ok) onRefuse(outcome.reason)
    },
    onCancel: () => {
      stop()
      announce('The link was cancelled.')
    },
    onRelease: stop,
  })

  // The rows can scroll under a pointer that rests.
  const followScroll = useEffectEvent(() => {
    if (lastPoint.current) move(lastPoint.current)
  })
  useEffect(() => {
    if (!press || !scroller) return
    const listener = (): void => followScroll()
    scroller.addEventListener('scroll', listener)
    return () => scroller.removeEventListener('scroll', listener)
  }, [press, scroller])

  if (press && (!canEdit || !schedule?.tasks.has(press.from.id))) {
    setPress(null)
    setOffset(null)
    setAbandoned({ message: 'The link was cancelled, because the project changed.' })
  }
  const cleanUp = useEffectEvent((message: string) => {
    lastPoint.current = null
    announce(message)
  })
  useEffect(() => {
    if (abandoned) cleanUp(abandoned.message)
  }, [abandoned])

  const from = press?.from
  const to = from && offset ? findEnd(from, offset) : null
  const key = from && to ? JSON.stringify([from, to]) : null
  // The store checks what it would check when the link is dropped.
  const refusal = useMemo(() => {
    if (!from || !to) return null
    const result = onPreview(commandFor(from, to))
    return result.ok ? null : result.reason
    // `key` stands for both ends.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [key, data, onPreview])
  const draft: LinkDraft | null = from && offset ? { from, at: { x: x + offset.x, y: offset.y }, to, refusal } : null

  return {
    draft,
    startDraw: (end: BarEnd, event: ReactPointerEvent): void => {
      if (!canEdit || event.button !== 0 || !event.isPrimary) return
      setPress({ from: end, pointerId: event.pointerId, pointerType: event.pointerType, origin: { x: event.clientX, y: event.clientY } })
    },
  }
}
