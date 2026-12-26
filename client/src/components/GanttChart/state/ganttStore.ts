import { applyChangeSet, diffData, findMoved, scheduleOf } from '../engine/changeSet.ts'
import type { ChangeSet } from '../engine/changeSet.ts'
import { updateSchedule } from '../engine/incremental.ts'
import type { Project, ScheduleFailure, ScheduleRun, ProjectData } from '../engine/schedule.ts'
import type { ScheduledTask } from '../engine/rollup.ts'
import type { TaskId } from '../engine/types.ts'
import type { Command, CommandContext } from './commands'
import { createGanttState, ganttReducer } from './ganttReducer'
import type { GanttAction, GanttState } from './ganttReducer'

export interface StoreOptions {
  /** Saves a change set. Without it, nothing can be changed. */
  onChange: ((changes: ChangeSet) => Promise<void>) | undefined
  /** True, or the reason why the user may not do this. */
  canChange: ((changes: ChangeSet) => true | string) | undefined
  readOnly: boolean
  announce: (message: string) => void
  /**
   * Runs something once the application's latest data has arrived. A save often ends in the same
   * moment in which the application updates its data, and the chart must see the data first.
   */
  whenSettled: (task: () => void) => void
}

export type Outcome = { ok: true; expandId?: TaskId; focusId?: TaskId } | { ok: false; reason: string }

/** What a command would do. */
export type PreviewResult =
  | { ok: true; entries: ReadonlyMap<TaskId, ScheduledTask>; otherCount: number; notes: readonly string[] }
  | { ok: false; reason: string }

export interface GanttStore {
  getState: () => GanttState
  subscribe: (onChange: () => void) => () => void
  setOptions: (options: StoreOptions) => void
  receive: (project: Project) => void
  canEdit: () => boolean
  /** Runs a command and sends the result. Refusals are returned, for the place where the user is. */
  execute: (command: Command) => Outcome
  /** Works out what a command would do, without doing it. `canChange` is only asked when it is done. */
  preview: (command: Command) => PreviewResult
  /** Shows a refusal above the chart, where there is no better place for it. */
  refuse: (reason: string) => void
  undo: () => Outcome
  redo: () => Outcome
  dismiss: (noticeId: number) => void
}

const createId = (): string => `gantt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

const describeFailure = (failure: ScheduleFailure, { data }: ScheduleRun): string => {
  if (failure.reason === 'cycle') return 'This would make tasks depend on each other in a circle.'
  const name = failure.reason === 'outOfRange' ? data.tasks.find(({ id }) => id === failure.taskId)?.name : undefined
  return name === undefined ? 'The project could not be scheduled after this.' : `“${name}” would be too far in the past or the future.`
}

/** How many tasks the scheduler moved, apart from those that the user changed. */
const describeEffects = ({ tasks, moved }: ChangeSet, { data }: ScheduleRun): string => {
  const changed = new Set(tasks.flatMap(({ before, after }) => [before?.id, after?.id]))
  const summaries = new Set(data.tasks.flatMap(({ id, kind }) => (kind === 'summary' ? [id] : [])))
  const count = moved.filter(({ id }) => !changed.has(id) && !summaries.has(id)).length
  return count === 0 ? '' : ` ${count} other ${count === 1 ? 'task' : 'tasks'} moved.`
}

/** Holds the project outside React, so that a change renders only the parts that show it. */
export const createGanttStore = (project: Project): GanttStore => {
  let state = createGanttState(project)
  let options: StoreOptions = {
    onChange: undefined,
    canChange: undefined,
    readOnly: false,
    announce: () => undefined,
    whenSettled: (task) => task(),
  }
  const listeners = new Set<() => void>()

  const dispatch = (action: GanttAction): void => {
    const known = new Set(state.notices.map(({ id }) => id))
    state = ganttReducer(state, action)
    for (const { id, text } of state.notices) if (!known.has(id)) options.announce(text)
    for (const listener of listeners) listener()
  }

  const canEdit = (): boolean => options.onChange !== undefined && !options.readOnly

  /** Sends the oldest change, unless one is on its way already. */
  const sendNext = (): void => {
    const [change] = state.pending
    const save = options.onChange
    if (!change || change.isSending || !save) return
    dispatch({ type: 'send', id: change.id })
    const finish = (action: GanttAction): void =>
      options.whenSettled(() => {
        dispatch(action)
        sendNext()
      })
    const send = async (): Promise<void> => save(change.changeSet)
    send().then(
      () => finish({ type: 'saved', id: change.id }),
      (error: unknown) => {
        const reason = error instanceof Error && error.message !== '' ? error.message : null
        finish({ type: 'failed', id: change.id, reason })
      },
    )
  }

  const refuseLocked = (changedIds: readonly (TaskId | undefined)[]): { ok: false; reason: string } | null => {
    const changed = new Set(changedIds)
    const locked = state.run.data.tasks.find(({ id, readOnly }) => readOnly && changed.has(id))
    return locked ? { ok: false, reason: `“${locked.name}” is read-only.` } : null
  }

  /** The last schedule that was tried. A command often tries the one that its result needs again. */
  let lastTry: { base: ScheduleRun; data: ProjectData; run: ScheduleRun } | null = null
  const tryData = (base: ScheduleRun, { tasks, dependencies }: ProjectData): ScheduleRun => {
    if (lastTry?.base !== base || lastTry.data.tasks !== tasks || lastTry.data.dependencies !== dependencies) {
      lastTry = { base, data: { tasks, dependencies }, run: updateSchedule(base, { ...base.project, tasks, dependencies }) }
    }
    return lastTry.run
  }

  const contextOf = (run: ScheduleRun): CommandContext => ({
    ...run.data,
    schedule: scheduleOf(run),
    calendar: run.calendar.ok ? run.calendar.calendar : null,
    createId,
    reschedule: (tasks) => scheduleOf(tryData(run, { tasks, dependencies: run.data.dependencies })),
  })

  /** Works out what a change does to the schedule, and whether it is allowed. */
  const prepare = (changes: ChangeSet): { ok: true; run: ScheduleRun; changeSet: ChangeSet } | { ok: false; reason: string } => {
    const { run } = state
    const applied = applyChangeSet(run.project, changes)
    if (!applied.ok) return { ok: false, reason: applied.message }
    const next = updateSchedule(run, { ...run.project, tasks: applied.tasks, dependencies: applied.dependencies })
    if (!next.result.ok && run.result.ok) return { ok: false, reason: describeFailure(next.result.failure, next) }

    const locked = refuseLocked([
      ...changes.tasks.map(({ before }) => before?.id),
      ...changes.dependencies.map(({ before, after }) => (before ?? after)?.toId),
    ])
    if (locked) return locked

    const changeSet = { ...changes, moved: findMoved(scheduleOf(run), scheduleOf(next)) }
    const answer = options.canChange?.(changeSet) ?? true
    return answer === true ? { ok: true, run: next, changeSet } : { ok: false, reason: answer }
  }

  const READ_ONLY = { ok: false, reason: 'This chart is read-only.' } as const

  const step = (direction: 'undo' | 'redo'): Outcome => {
    if (!canEdit()) return READ_ONLY
    const target = state[direction].at(-1)
    if (!target) return { ok: false, reason: `There is nothing to ${direction}.` }
    const prepared = prepare(direction === 'undo' ? target.backward : target.forward)
    if (!prepared.ok) return prepared
    dispatch({ type: 'commit', direction, changeSet: prepared.changeSet, run: prepared.run })
    options.announce(`${direction === 'undo' ? 'Undone' : 'Redone'}: ${target.label}.${describeEffects(prepared.changeSet, prepared.run)}`)
    sendNext()
    return { ok: true }
  }

  return {
    getState: () => state,
    subscribe: (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    setOptions: (next) => {
      options = next
    },
    receive: (next) => {
      const { base } = state
      const isSame =
        base.tasks === next.tasks &&
        base.dependencies === next.dependencies &&
        base.calendar === next.calendar &&
        base.projectStart === next.projectStart
      if (!isSame) dispatch({ type: 'receive', project: next })
    },
    canEdit,
    execute: (command) => {
      if (!canEdit()) return READ_ONLY
      const { data } = state.run
      const result = command(contextOf(state.run))
      if (!result.ok) return result
      const forward = diffData(data, result)
      const outcome: Outcome = { ok: true, expandId: result.expandId, focusId: result.focusId }
      if (forward.tasks.length + forward.dependencies.length + forward.order.length === 0) return outcome
      const prepared = prepare(forward)
      if (!prepared.ok) return prepared
      dispatch({
        type: 'commit',
        direction: 'do',
        label: result.label,
        forward: prepared.changeSet,
        backward: diffData(result, data),
        run: prepared.run,
      })
      options.announce(`${result.label}.${describeEffects(prepared.changeSet, prepared.run)}`)
      sendNext()
      return outcome
    },
    preview: (command) => {
      if (!canEdit()) return READ_ONLY
      const { run } = state
      const result = command(contextOf(run))
      if (!result.ok) return result
      const { tasks, dependencies, notes = [] } = result
      const old = new Map(run.data.tasks.map((task) => [task.id, task]))
      const changed = new Set(tasks.flatMap((task) => (old.get(task.id) === task ? [] : [task.id])))
      const oldLinks = new Set(run.data.dependencies)
      const newLinks = new Set(dependencies)
      const changedLinks = [...dependencies.filter((link) => !oldLinks.has(link)), ...run.data.dependencies.filter((link) => !newLinks.has(link))]
      // A link belongs to the task that depends on the other.
      const locked = refuseLocked([...changed, ...changedLinks.map(({ toId }) => toId)])
      if (locked) return locked
      const next = tryData(run, result)
      if (!next.result.ok) return { ok: false, reason: describeFailure(next.result.failure, next) }

      const before = scheduleOf(run)
      const entries = new Map<TaskId, ScheduledTask>()
      let otherCount = 0
      for (const [id, entry] of next.result.schedule.tasks) {
        const was = before?.tasks.get(id)
        if (was === entry) continue
        const hasMoved = was?.start !== entry.start || was.end !== entry.end
        if (hasMoved || was.progress !== entry.progress) entries.set(id, entry)
        if (hasMoved && !changed.has(id) && old.get(id)?.kind !== 'summary') otherCount += 1
      }
      return { ok: true, entries, otherCount, notes }
    },
    refuse: (reason) => dispatch({ type: 'refuse', reason }),
    undo: () => step('undo'),
    redo: () => step('redo'),
    dismiss: (id) => dispatch({ type: 'dismiss', id }),
  }
}
