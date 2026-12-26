export type TaskId = string

/** A moment in time as ISO text with an offset, such as `2026-03-02T15:00:00Z`. */
export type IsoInstant = string

export interface TaskBase<TMeta> {
  id: TaskId
  parentId: TaskId | null
  name: string
  readOnly?: boolean
  meta?: TMeta
}

export interface Assignee {
  id: string
  name: string
}

/** The dates that were planned originally. */
export interface Baseline {
  start: IsoInstant
  end: IsoInstant
}

export type Constraint =
  | { type: 'startNoEarlierThan'; date: IsoInstant }
  | { type: 'finishNoLaterThan'; date: IsoInstant }
  | { type: 'mustStartOn'; date: IsoInstant }

export type Scheduling =
  | { mode: 'manual'; start: IsoInstant }
  | { mode: 'auto'; constraint?: Constraint }

export interface WorkTask<TMeta = unknown> extends TaskBase<TMeta> {
  kind: 'task'
  /** Working minutes, greater than 0. */
  durationMinutes: number
  /** 0 to 100. */
  progress: number
  scheduling: Scheduling
  assignees?: Assignee[]
  baseline?: Baseline
}

export interface MilestoneTask<TMeta = unknown> extends TaskBase<TMeta> {
  kind: 'milestone'
  complete: boolean
  scheduling: Scheduling
  baseline?: Baseline
}

/** Its dates and progress come from its children. */
export interface SummaryTask<TMeta = unknown> extends TaskBase<TMeta> {
  kind: 'summary'
}

export type GanttTask<TMeta = unknown> = WorkTask<TMeta> | MilestoneTask<TMeta> | SummaryTask<TMeta>

/** Finish-to-start, start-to-start, finish-to-finish or start-to-finish. */
export type DependencyType = 'FS' | 'SS' | 'FF' | 'SF'

export interface Dependency {
  id: string
  fromId: TaskId
  toId: TaskId
  type: DependencyType
  /** Working minutes. Negative means lead. */
  lagMinutes: number
}

/** 1 is Monday. */
export type Weekday = 1 | 2 | 3 | 4 | 5 | 6 | 7

/** Wall-clock times as `HH:mm`. The end is exclusive and may be `24:00`. */
export interface WorkInterval {
  start: string
  end: string
}

export interface CalendarException {
  /** `YYYY-MM-DD` in the calendar's time zone. */
  date: string
  /** Replaces the hours of the normal week. Empty means a day off. */
  intervals: WorkInterval[]
}

export interface WorkCalendar {
  /** IANA zone. */
  timeZone: string
  week: Record<Weekday, WorkInterval[]>
  exceptions: CalendarException[]
}
