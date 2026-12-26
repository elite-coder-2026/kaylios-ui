import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react'
import type { PointerEvent as ReactPointerEvent, RefObject } from 'react'
import type { ScreenPoint } from '../../EventCalendar/hooks/autoScroll'
import { isRightToLeft } from '../../EventCalendar/hooks/isRightToLeft'
import { useKeyboardSession } from '../../EventCalendar/hooks/useKeyboardSession'
import { usePointerSession } from '../../EventCalendar/hooks/usePointerSession'
import type { PointerPress } from '../../EventCalendar/hooks/usePointerSession'
import type { EpochMs } from '../engine/instant.ts'
import type { ScheduledTask } from '../engine/rollup.ts'
import type { ProjectData, Schedule } from '../engine/schedule.ts'
import type { GanttTask, TaskId } from '../engine/types.ts'
import { workingMinutesBetween } from '../engine/workingTime.ts'
import type { CompiledCalendar } from '../engine/calendar.ts'
import { setDuration, setProgress } from '../state/commands'
import type { Command } from '../state/commands'
import { useFormats } from '../state/ganttContext'
import type { Outcome, PreviewResult } from '../state/ganttStore'
import { inOrder, moveTo } from '../state/moveCommands'
import type { PreviewStore } from '../state/previewStore'
import { freeEdge, SNAP_UNITS, snapEdge, stepEdge } from '../timeline/snap'
import type { SnapGrid } from '../timeline/snap'
import type { TimeScale } from '../timeline/timeScale'
import { paneOffset } from './paneOffset'

export type BarGrip = 'move' | 'end' | 'progress'
const PROGRESS_STEP = 5

interface Options {
  data: ProjectData
  schedule: Schedule | null
  calendar: CompiledCalendar | null
  canEdit: boolean
  root: HTMLElement | null
  scrollbarRef: RefObject<HTMLElement | null>
  scale: TimeScale
  /** The pixel at the start of the pane. */
  x: number
  paneWidth: number
  preview: PreviewStore
  onPreview: (command: Command) => PreviewResult
  onEdit: (command: Command) => Outcome
  onRefuse: (reason: string) => void
  onShow: (instant: EpochMs) => void
  announce: (message: string) => void
}

interface Press extends PointerPress {
  taskId: TaskId
  grip: BarGrip
  /** The date under the pointer when it went down. */
  grabbed: EpochMs
}

/** An edit with the arrow keys. Nothing is saved until Enter. */
interface KeyEdit {
  taskId: TaskId
  start: EpochMs | null
  durationMinutes: number | null
}

const commandOf = ({ taskId, start, durationMinutes }: KeyEdit): Command | null => {
  const move = start === null ? null : moveTo(taskId, start)
  const resize = durationMinutes === null ? null : setDuration(taskId, durationMinutes)
  return move && resize ? inOrder(move, resize) : (move ?? resize)
}

/** Moves, stretches and fills bars, with the pointer or the arrow keys. Shows a preview until it is saved. */
export const useBarEdit = ({
  data,
  schedule,
  calendar,
  canEdit,
  root,
  scrollbarRef,
  scale,
  x,
  paneWidth,
  preview,
  onPreview,
  onEdit,
  onRefuse,
  onShow,
  announce,
}: Options) => {
  const { formatDateTime } = useFormats()
  const [press, setPress] = useState<Press | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [keyEdit, setKeyEdit] = useState<KeyEdit | null>(null)
  /** Set when the project changed under an edit and ended it. */
  const [abandoned, setAbandoned] = useState<{ message: string } | null>(null)
  // A new object for a new element, so that the listeners on the element follow it.
  const rootRef = useMemo(() => ({ current: root }), [root])
  /** What would be saved, and what it was made from, so that the same place is not worked out twice. */
  const pending = useRef<{ command: Command; key: string } | null>(null)
  const lastPoint = useRef<{ point: ScreenPoint; isFree: boolean } | null>(null)
  const isAltDown = useRef(false)

  const grid: SnapGrid | null = calendar && { calendar, unit: SNAP_UNITS[scale.zoom] }
  const activeId = press?.taskId ?? keyEdit?.taskId ?? null
  const activeTask = activeId === null ? undefined : data.tasks.find(({ id }) => id === activeId)

  const show = (taskId: TaskId, command: Command): PreviewResult => {
    const result = onPreview(command)
    const { entries, otherCount, notes } = result.ok ? result : { entries: new Map<TaskId, ScheduledTask>(), otherCount: 0, notes: [] }
    preview.set({ taskId, entries, otherCount, notes, refusal: result.ok ? null : result.reason })
    return result
  }
  const stop = (): void => {
    pending.current = null
    lastPoint.current = null
    setPress(null)
    setIsDragging(false)
    setKeyEdit(null)
    preview.set(null)
  }
  const cancel = (): void => {
    const name = activeTask?.name
    stop()
    if (name !== undefined) announce(`“${name}”: change cancelled.`)
  }
  const save = (command: Command | null): void => {
    const outcome = command && onEdit(command)
    // After the edit, so that the bars do not go back for a moment.
    stop()
    if (outcome && !outcome.ok) onRefuse(outcome.reason)
  }

  const dateAt = ({ x: clientX }: ScreenPoint): EpochMs => {
    return root ? scale.toInstant(x + paneOffset(root, clientX)) : scale.from
  }

  const drag = (point: ScreenPoint, isFree: boolean): void => {
    lastPoint.current = { point, isFree }
    const entry = press && schedule?.tasks.get(press.taskId)
    if (!press || !entry || !grid) return
    const { taskId, grip, grabbed } = press
    const distance = dateAt(point) - grabbed
    const place = isFree ? freeEdge : snapEdge
    let command: Command
    let value: number
    if (grip === 'move') {
      value = place(grid, 'start', entry.start + distance)
      command = moveTo(taskId, value)
    } else if (grip === 'end') {
      const end = place(grid, 'end', entry.end + distance)
      value = workingMinutesBetween(grid.calendar, entry.start, end)
      if (value <= 0) value = isFree ? 1 : workingMinutesBetween(grid.calendar, entry.start, stepEdge(grid, 'end', entry.start, 1))
      command = setDuration(taskId, value)
    } else {
      const done = entry.start + ((entry.end - entry.start) * entry.progress) / 100 + distance
      const step = isFree ? 1 : PROGRESS_STEP
      const percent = ((done - entry.start) / (entry.end - entry.start)) * 100
      value = Math.max(0, Math.min(100, Math.round(percent / step) * step))
      command = setProgress(taskId, value)
    }
    const key = `${grip} ${value}`
    if (pending.current?.key === key) return
    pending.current = { command, key }
    show(taskId, command)
  }

  usePointerSession({
    press,
    gridRef: rootRef,
    getScrollArea: () => {
      if (!root || !scrollbarRef.current) return null
      const { left, right } = root.getBoundingClientRect()
      // Bars only move sideways.
      return { element: scrollbarRef.current, left, right, top: Number.NEGATIVE_INFINITY, bottom: Number.POSITIVE_INFINITY }
    },
    onMove: (point) => {
      setIsDragging(true)
      drag(point, isAltDown.current)
    },
    onDrop: () => save(pending.current?.command ?? null),
    onCancel: cancel,
    onRelease: stop,
  })

  // Alt may be pressed or let go while the pointer rests.
  const followAlt = useEffectEvent((isDown: boolean) => {
    if (isAltDown.current === isDown) return
    isAltDown.current = isDown
    if (lastPoint.current) drag(lastPoint.current.point, isDown)
  })
  useEffect(() => {
    if (!press) return
    const listener = (event: PointerEvent | KeyboardEvent): void => followAlt(event.altKey)
    const events = ['pointermove', 'keydown', 'keyup'] as const
    for (const type of events) window.addEventListener(type, listener, { capture: true })
    return () => {
      isAltDown.current = false
      for (const type of events) window.removeEventListener(type, listener, { capture: true })
    }
  }, [press])

  const editWithKeys = (task: GanttTask, isResize: boolean, direction: -1 | 1): void => {
    const committed = schedule?.tasks.get(task.id)
    if (!grid || !committed) return
    const { start, end } = preview.get()?.entries.get(task.id) ?? committed
    const edit = keyEdit ?? { taskId: task.id, start: null, durationMinutes: null }
    const edge = stepEdge(grid, isResize ? 'end' : 'start', isResize ? end : start, direction)
    const durationMinutes = workingMinutesBetween(grid.calendar, start, edge)
    // The last step before the end would reach the start.
    if (isResize && task.kind === 'task' && durationMinutes <= 0) return
    const next = isResize ? { ...edit, durationMinutes } : { ...edit, start: edge }
    const command = commandOf(next)
    if (!command) return
    const result = show(task.id, command)
    if (!result.ok) {
      announce(result.reason)
      // Goes on from the last place that was possible.
      const last = commandOf(edit)
      if (last) show(task.id, last)
      return
    }
    setKeyEdit(next)
    const reached = result.entries.get(task.id) ?? committed
    const at = isResize ? reached.end : reached.start
    if (scale.toX(at) < x || scale.toX(at) > x + paneWidth) onShow(at)
    const others = result.otherCount === 0 ? '' : ` ${result.otherCount} other ${result.otherCount === 1 ? 'task moves' : 'tasks move'}.`
    announce([`${formatDateTime(reached.start)} to ${formatDateTime(reached.end)}.${others}`, ...result.notes].join(' '))
  }
  const pressKey = (event: Pick<KeyboardEvent, 'key' | 'shiftKey'>, task: GanttTask | undefined): boolean => {
    if (!task || !root || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return false
    editWithKeys(task, event.shiftKey, (event.key === 'ArrowRight') === isRightToLeft(root) ? -1 : 1)
    return true
  }
  useKeyboardSession({
    isActive: keyEdit !== null,
    onKey: (event) => pressKey(event, activeTask),
    onSave: () => save(keyEdit && commandOf(keyEdit)),
    onCancel: cancel,
  })

  // The project may change during an edit: by a save that ends, or by someone else.
  if (activeId !== null && (!activeTask || !canEdit || !schedule?.tasks.has(activeId))) {
    setPress(null)
    setIsDragging(false)
    setKeyEdit(null)
    setAbandoned({ message: activeTask ? `“${activeTask.name}” can no longer be changed.` : 'The task does not exist any more.' })
  }
  const cleanUp = useEffectEvent((message: string) => {
    pending.current = null
    lastPoint.current = null
    preview.set(null)
    announce(message)
  })
  useEffect(() => {
    if (abandoned) cleanUp(abandoned.message)
  }, [abandoned])
  const follow = useEffectEvent(() => {
    if (activeId === null) return
    const command = keyEdit ? commandOf(keyEdit) : pending.current?.command
    if (command) show(activeId, command)
  })
  useEffect(() => follow(), [data, schedule, canEdit])

  // Scrolling and zooming move the dates under a pointer that rests.
  const followScroll = useEffectEvent(() => {
    if (isDragging && lastPoint.current) drag(lastPoint.current.point, lastPoint.current.isFree)
  })
  useEffect(() => followScroll(), [x, scale])
  useEffect(() => () => preview.set(null), [preview])

  return {
    isEditing: isDragging || keyEdit !== null,
    startDrag: (taskId: TaskId, grip: BarGrip, event: ReactPointerEvent): void => {
      if (!canEdit || event.button !== 0 || !event.isPrimary) return
      const origin = { x: event.clientX, y: event.clientY }
      setPress({ taskId, grip, grabbed: dateAt(origin), pointerId: event.pointerId, pointerType: event.pointerType, origin })
    },
    /** Starts an edit with an arrow key. Returns whether the key meant anything. */
    startKeys: (taskId: TaskId, event: Pick<KeyboardEvent, 'key' | 'shiftKey'>): boolean =>
      canEdit && pressKey(event, data.tasks.find(({ id }) => id === taskId)),
  }
}
