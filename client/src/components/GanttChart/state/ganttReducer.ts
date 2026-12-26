import { applyChangeSet, isEqualData } from '../engine/changeSet.ts'
import type { ChangeSet, RecordChange } from '../engine/changeSet.ts'
import { updateSchedule } from '../engine/incremental.ts'
import { startSchedule } from '../engine/schedule.ts'
import type { Project, ProjectData, ScheduleRun } from '../engine/schedule.ts'

/** One user action that can be undone. IDs grow, so they tell which of two steps came first. */
export interface HistoryStep {
  id: number
  label: string
  forward: ChangeSet
  backward: ChangeSet
}

export type Direction = 'do' | 'undo' | 'redo'

/** A change that shows already but is not saved yet. */
export interface PendingChange {
  id: number
  step: HistoryStep
  direction: Direction
  changeSet: ChangeSet
  isSending: boolean
}

export interface Notice {
  id: number
  kind: 'refused' | 'reverted'
  text: string
}

export interface GanttState {
  /** What the application passed in. */
  base: Project
  /** Oldest first. They are sent one at a time in this order. */
  pending: readonly PendingChange[]
  undo: readonly HistoryStep[]
  redo: readonly HistoryStep[]
  /** The schedule of `base` with everything in `pending` on top. */
  run: ScheduleRun
  notices: readonly Notice[]
  nextId: number
}

export type GanttAction =
  | { type: 'receive'; project: Project }
  | { type: 'commit'; label: string; direction: 'do'; forward: ChangeSet; backward: ChangeSet; run: ScheduleRun }
  | { type: 'commit'; direction: 'undo' | 'redo'; changeSet: ChangeSet; run: ScheduleRun }
  | { type: 'send'; id: number }
  | { type: 'saved'; id: number }
  | { type: 'failed'; id: number; reason: string | null }
  | { type: 'refuse'; reason: string }
  | { type: 'dismiss'; id: number }

const MAX_STEPS = 100

export const createGanttState = (project: Project): GanttState => ({
  base: project,
  pending: [],
  undo: [],
  redo: [],
  run: startSchedule(project),
  notices: [],
  nextId: 1,
})

const idOf = ({ before, after }: RecordChange<{ id: string }>): string => before?.id ?? after?.id ?? ''

/** Keeps the steps that can still be taken, one after the other from the newest. */
const pruneSteps = (steps: readonly HistoryStep[], data: ProjectData, changesOf: (step: HistoryStep) => ChangeSet): HistoryStep[] => {
  if (steps.length === 0) return []
  const tasks = new Map<string, unknown>(data.tasks.map((task) => [task.id, task]))
  const dependencies = new Map<string, unknown>(data.dependencies.map((link) => [link.id, link]))
  const kept: HistoryStep[] = []
  for (const step of steps.toReversed()) {
    const changes = changesOf(step)
    const records = [
      ...changes.tasks.map((change) => ({ ...change, id: idOf(change), current: tasks })),
      ...changes.dependencies.map((change) => ({ ...change, id: idOf(change), current: dependencies })),
    ]
    const hasRows = records.length > 0 || changes.order.some(({ id }) => tasks.has(id))
    if (!hasRows || records.some(({ id, before, current }) => !isEqualData(current.get(id) ?? null, before))) continue
    for (const { id, after, current } of records) {
      if (after) current.set(id, after)
      else current.delete(id)
    }
    kept.push(step)
  }
  return kept.reverse()
}

/** Whether a change needs one that is about to be taken back. */
const dependsOn = (later: ChangeSet, earlier: ChangeSet): boolean => {
  const touched = new Set([...earlier.tasks, ...earlier.dependencies].map(idOf))
  // A new task, or one that became a summary, is needed by everything that refers to it.
  const provided = new Set(
    earlier.tasks.flatMap(({ before, after }) => (after && before?.kind !== after.kind ? [after.id] : [])),
  )
  return (
    [...later.tasks, ...later.dependencies].some((change) => touched.has(idOf(change))) ||
    later.tasks.some(({ after }) => after?.parentId !== null && after !== null && provided.has(after.parentId)) ||
    later.dependencies.some(({ after }) => after !== null && (provided.has(after.fromId) || provided.has(after.toId)))
  )
}

interface Rebased {
  run: ScheduleRun
  pending: PendingChange[]
  dropped: PendingChange[]
}

/** Puts the pending changes on top of the application's data again. */
const rebase = (previous: ScheduleRun, base: Project, pending: readonly PendingChange[]): Rebased => {
  let data: ProjectData = base
  const kept: PendingChange[] = []
  const dropped: PendingChange[] = []
  for (const change of pending) {
    const applied = applyChangeSet(data, change.changeSet)
    if (applied.ok) data = applied
    // A change on its way cannot be called back. The application's data shows until the answer comes.
    if (applied.ok || change.isSending) kept.push(change)
    else dropped.push(change)
  }
  const run = updateSchedule(previous, { ...base, tasks: data.tasks, dependencies: data.dependencies })
  const last = kept.at(-1)
  // Changes that were fine one by one can still make a circle together.
  if (!run.result.ok && last && !last.isSending && updateSchedule(previous, base).result.ok) {
    const shorter = rebase(previous, base, kept.slice(0, -1))
    return { ...shorter, dropped: [...dropped, ...shorter.dropped, last] }
  }
  return { run, pending: kept, dropped }
}

const byAge = (steps: readonly HistoryStep[], step: HistoryStep): HistoryStep[] =>
  [...steps.filter(({ id }) => id !== step.id), step].sort((a, b) => a.id - b.id)

/** Takes changes that were not saved out of the history, or puts back the steps they had undone. */
const revertHistory = (state: Pick<GanttState, 'undo' | 'redo'>, reverted: readonly PendingChange[]): Pick<GanttState, 'undo' | 'redo'> => {
  let { undo, redo } = state
  for (const { step, direction } of reverted.toReversed()) {
    redo = redo.filter(({ id }) => id !== step.id)
    if (direction === 'undo') {
      undo = byAge(undo, step)
      continue
    }
    undo = undo.filter(({ id }) => id !== step.id)
    if (direction === 'redo' && undo.every(({ id }) => id < step.id)) redo = [...redo, step]
  }
  return { undo, redo }
}

const verbs: Record<Direction, string> = { do: '', undo: 'Undo: ', redo: 'Redo: ' }
export const describeChange = ({ step, direction }: Pick<PendingChange, 'step' | 'direction'>): string => `${verbs[direction]}${step.label}`

const listChanges = (changes: readonly PendingChange[]): string => changes.map(describeChange).join('; ')

/** Ends every action after which the application's data or the list of pending changes is different. */
const settle = (
  state: GanttState,
  base: Project,
  pending: readonly PendingChange[],
  reverted: readonly PendingChange[],
  explain: (dropped: readonly PendingChange[]) => string,
): GanttState => {
  const next = rebase(state.run, base, pending)
  const lost = [...reverted, ...next.dropped]
  const history = revertHistory(state, lost)
  const data = next.run.data
  return {
    ...state,
    base,
    pending: next.pending,
    run: next.run,
    undo: pruneSteps(history.undo, data, ({ backward }) => backward),
    redo: pruneSteps(history.redo, data, ({ forward }) => forward),
    notices: lost.length === 0 ? state.notices : [...state.notices, { id: state.nextId, kind: 'reverted', text: explain(next.dropped) }],
    nextId: state.nextId + 1,
  }
}

export const ganttReducer = (state: GanttState, action: GanttAction): GanttState => {
  switch (action.type) {
    case 'receive':
      return settle(
        state,
        action.project,
        state.pending,
        [],
        (dropped) => `The project was changed by someone else. This was undone: ${listChanges(dropped)}.`,
      )
    case 'commit': {
      const { undo, redo, nextId } = state
      const step =
        action.direction === 'do'
          ? { id: nextId, label: action.label, forward: action.forward, backward: action.backward }
          : (action.direction === 'undo' ? undo : redo).at(-1)
      if (!step) return state
      const changeSet = action.direction === 'do' ? action.forward : action.changeSet
      return {
        ...state,
        run: action.run,
        pending: [...state.pending, { id: nextId, step, direction: action.direction, changeSet, isSending: false }],
        undo: action.direction === 'undo' ? undo.slice(0, -1) : [...undo, step].slice(-MAX_STEPS),
        redo: action.direction === 'do' ? [] : action.direction === 'undo' ? [...redo, step] : redo.slice(0, -1),
        notices: state.notices.filter(({ kind }) => kind !== 'refused'),
        nextId: nextId + 1,
      }
    }
    case 'send':
      return { ...state, pending: state.pending.map((change) => (change.id === action.id ? { ...change, isSending: true } : change)) }
    case 'saved':
      return settle(
        state,
        state.base,
        state.pending.filter(({ id }) => id !== action.id),
        [],
        (dropped) => `The project was changed by someone else. This was undone: ${listChanges(dropped)}.`,
      )
    case 'failed': {
      const failed = state.pending.find(({ id }) => id === action.id)
      if (!failed) return state
      const reverted = [failed]
      const rest = state.pending.filter((change) => {
        if (change === failed) return false
        const isLost = reverted.some(({ changeSet }) => dependsOn(change.changeSet, changeSet))
        if (isLost) reverted.push(change)
        return !isLost
      })
      const reason = action.reason === null ? '' : ` ${action.reason}`
      return settle(state, state.base, rest, reverted, (dropped) => {
        const others = [...reverted.slice(1), ...dropped]
        const also = others.length === 0 ? '' : ` These changes needed it and were undone too: ${listChanges(others)}.`
        return `This could not be saved and was undone: ${describeChange(failed)}.${reason}${also}`
      })
    }
    case 'refuse':
      return {
        ...state,
        notices: [...state.notices.filter(({ kind }) => kind !== 'refused'), { id: state.nextId, kind: 'refused', text: action.reason }],
        nextId: state.nextId + 1,
      }
    case 'dismiss':
      return { ...state, notices: state.notices.filter(({ id }) => id !== action.id) }
  }
}
