import { useState } from 'react'
import type { RefObject } from 'react'
import type { TaskGridActions, TaskGridHandle } from '../components/TaskGrid/TaskGrid.types'
import type { TaskId } from '../engine/types.ts'
import { addTask, deleteTasks, duplicate, indent, moveRows, outdent, shiftRows } from './commands'
import type { Command, DropPosition } from './commands'
import type { GanttStore, Outcome } from './ganttStore'
import { topmost, withDescendants } from './tree'
import type { TaskTree, TreeRow } from './tree'

interface Options {
  store: GanttStore
  gridRef: RefObject<TaskGridHandle | null>
  tree: TaskTree
  rows: readonly TreeRow[]
  selected: ReadonlySet<TaskId>
  activeId: TaskId | null
  onExpand: (id: TaskId) => void
}

export interface TaskActions extends TaskGridActions {
  /** Whether there is a task to act on. */
  hasTarget: boolean
  /** The only task to act on. Null when there are none or several. */
  onlyTarget: TaskId | null
  drop: (draggedId: TaskId, targetId: TaskId, position: DropPosition) => void
  undo: () => void
  redo: () => void
  /** What a deletion would take along, while the user is asked about it. */
  question: { name: string; count: number } | null
  answer: (isSure: boolean) => void
}

/** What the toolbar and the grid's shortcuts do. They act on the selection, or else on the active task. */
export const useTaskActions = ({ store, gridRef, tree, rows, selected, activeId, onExpand }: Options): TaskActions => {
  const [question, setQuestion] = useState<{ ids: ReadonlySet<TaskId>; name: string; count: number } | null>(null)
  const exists = (id: TaskId): boolean => tree.rowOf.has(id)
  const chosen = [...selected].filter(exists)
  const isActiveElsewhere = activeId !== null && exists(activeId) && !selected.has(activeId)
  const targets = new Set(isActiveElsewhere ? [activeId] : chosen)

  const report = (outcome: Outcome): void => {
    if (!outcome.ok) {
      store.refuse(outcome.reason)
      return
    }
    if (outcome.expandId !== undefined) onExpand(outcome.expandId)
    if (outcome.focusId !== undefined) gridRef.current?.editName(outcome.focusId)
  }
  const run = (command: Command): void => report(store.execute(command))

  const remove = (ids: ReadonlySet<TaskId>): void => {
    const gone = withDescendants(tree, ids)
    const first = rows.findIndex(({ task }) => gone.has(task.id))
    const next = rows.slice(first).find(({ task }) => !gone.has(task.id)) ?? rows[first - 1]
    const outcome = store.execute(deleteTasks(ids))
    report(outcome)
    if (outcome.ok && next) gridRef.current?.focusTask(next.task.id)
  }

  return {
    hasTarget: targets.size > 0,
    onlyTarget: targets.size === 1 ? ([...targets][0] ?? null) : null,
    add: (side) => {
      const chosenRows = rows.filter(({ task }) => targets.has(task.id))
      const beside = side === 'above' ? chosenRows[0] : chosenRows.at(-1)
      run(addTask(beside?.task.id ?? null, side))
    },
    indent: () => run(indent(targets)),
    outdent: () => run(outdent(targets)),
    shift: (direction) => run(shiftRows(targets, direction)),
    duplicate: () => run(duplicate(targets)),
    drop: (draggedId, targetId, position) => run(moveRows(selected.has(draggedId) ? selected : new Set([draggedId]), targetId, position)),
    remove: () => {
      const roots = topmost(tree, targets)
      const count = withDescendants(tree, targets).size - roots.length
      if (count === 0) remove(targets)
      else setQuestion({ ids: targets, name: roots.length === 1 ? `“${roots[0]?.task.name}”` : `${roots.length} tasks`, count })
    },
    undo: () => report(store.undo()),
    redo: () => report(store.redo()),
    question,
    answer: (isSure) => {
      setQuestion(null)
      if (isSure && question) remove(question.ids)
    },
  }
}
