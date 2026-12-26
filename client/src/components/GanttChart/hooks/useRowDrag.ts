import { useState } from 'react'
import type { PointerEvent, RefObject } from 'react'
import { usePointerSession } from '../../EventCalendar/hooks/usePointerSession'
import type { PointerPress } from '../../EventCalendar/hooks/usePointerSession'
import type { TaskId } from '../engine/types.ts'
import type { DropPosition } from '../state/commands'
import type { TreeRow } from '../state/tree'
import { HEADER_HEIGHT, ROW_HEIGHT } from '../timeline/metrics'

export interface RowDrop {
  targetId: TaskId
  index: number
  position: DropPosition
}

/** Where a row dropped at `y` goes. The middle of a summary means inside it. */
export const findDrop = (rows: readonly TreeRow[], y: number, isOpen: (id: TaskId) => boolean): RowDrop | null => {
  const index = Math.max(0, Math.min(rows.length - 1, Math.floor(y / ROW_HEIGHT)))
  const row = rows[index]
  if (!row) return null
  const part = y / ROW_HEIGHT - index
  const { id, kind } = row.task
  if (kind !== 'summary') return { targetId: id, index, position: part < 0.5 ? 'before' : 'after' }
  if (part < 0.25) return { targetId: id, index, position: 'before' }
  // Below an open summary come its own tasks, so its lower edge is not the place after it.
  const isInside = part < 0.75 || (row.hasChildren && isOpen(id))
  return { targetId: id, index, position: isInside ? 'inside' : 'after' }
}

interface Options {
  rows: readonly TreeRow[]
  gridRef: RefObject<HTMLElement | null>
  /** The element whose top is the top of the first row. */
  bodyRef: RefObject<HTMLElement | null>
  scroller: HTMLElement | null
  isOpen: (id: TaskId) => boolean
  /** Whether the dragged rows may go there. */
  canDrop: (draggedId: TaskId, drop: RowDrop) => boolean
  onDrop: (draggedId: TaskId, drop: RowDrop) => void
}

interface DragState extends PointerPress {
  taskId: TaskId
}

/** Dragging a row by its number. Nothing changes until it is dropped. */
export const useRowDrag = ({ rows, gridRef, bodyRef, scroller, isOpen, canDrop, onDrop }: Options) => {
  const [press, setPress] = useState<DragState | null>(null)
  const [drop, setDrop] = useState<RowDrop | null>(null)
  const stop = (): void => {
    setPress(null)
    setDrop(null)
  }

  usePointerSession({
    press,
    gridRef,
    getScrollArea: () => {
      if (!scroller) return null
      const { top, bottom } = scroller.getBoundingClientRect()
      // Rows only move up and down.
      return { element: scroller, top: top + HEADER_HEIGHT, bottom, left: Number.NEGATIVE_INFINITY, right: Number.POSITIVE_INFINITY }
    },
    onMove: ({ y }) => {
      const body = bodyRef.current
      if (!body || !press) return
      const next = findDrop(rows, y - body.getBoundingClientRect().top, isOpen)
      const allowed = next && canDrop(press.taskId, next) ? next : null
      setDrop((old) => (old?.targetId === allowed?.targetId && old?.position === allowed?.position ? old : allowed))
    },
    onDrop: () => {
      if (press && drop) onDrop(press.taskId, drop)
      stop()
    },
    onCancel: stop,
    onRelease: stop,
  })

  return {
    drop,
    startDrag: (taskId: TaskId, event: PointerEvent): void => {
      if (event.button !== 0 || !event.isPrimary) return
      setPress({ taskId, pointerId: event.pointerId, pointerType: event.pointerType, origin: { x: event.clientX, y: event.clientY } })
    },
  }
}
