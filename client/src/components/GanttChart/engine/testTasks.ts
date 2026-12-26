import type { Dependency, DependencyType, MilestoneTask, Scheduling, SummaryTask, WorkTask } from './types.ts'

export const workTask = (id: string, durationMinutes: number, changes: Partial<WorkTask> = {}): WorkTask => ({
  kind: 'task',
  id,
  parentId: null,
  name: id,
  durationMinutes,
  progress: 0,
  scheduling: { mode: 'auto' },
  ...changes,
})

export const milestone = (id: string, changes: Partial<MilestoneTask> = {}): MilestoneTask => ({
  kind: 'milestone',
  id,
  parentId: null,
  name: id,
  complete: false,
  scheduling: { mode: 'auto' },
  ...changes,
})

export const summary = (id: string, parentId: string | null = null): SummaryTask => ({
  kind: 'summary',
  id,
  parentId,
  name: id,
})

/** Its ID reads like `A-FS-B`. */
export const link = (fromId: string, toId: string, type: DependencyType = 'FS', lagMinutes = 0): Dependency => ({
  id: `${fromId}-${type}-${toId}`,
  fromId,
  toId,
  type,
  lagMinutes,
})

export const manual = (start: string): { scheduling: Scheduling } => ({ scheduling: { mode: 'manual', start } })

export const constrained = (
  type: 'startNoEarlierThan' | 'finishNoLaterThan' | 'mustStartOn',
  date: string,
): { scheduling: Scheduling } => ({ scheduling: { mode: 'auto', constraint: { type, date } } })
