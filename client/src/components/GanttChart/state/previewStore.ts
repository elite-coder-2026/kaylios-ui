import { useSyncExternalStore } from 'react'
import type { ScheduledTask } from '../engine/rollup.ts'
import type { TaskId } from '../engine/types.ts'

/** What an edit in progress would do. Nothing of it is saved. */
export interface BarPreview {
  taskId: TaskId
  /** The bars that would change, with their new dates and progress. */
  entries: ReadonlyMap<TaskId, ScheduledTask>
  /** How many other tasks would move, without summaries. */
  otherCount: number
  /** What the user should know, one sentence each. */
  notes: readonly string[]
  /** Why the edit is not possible, or null. */
  refusal: string | null
}

export interface PreviewStore {
  get: () => BarPreview | null
  set: (preview: BarPreview | null) => void
  subscribe: (onChange: () => void) => () => void
}

const looksSame = (a: ScheduledTask, b: ScheduledTask): boolean => a.start === b.start && a.end === b.end && a.progress === b.progress

/** Holds the preview outside React, so that a drag renders only the bars that it changes. */
export const createPreviewStore = (): PreviewStore => {
  let current: BarPreview | null = null
  const listeners = new Set<() => void>()
  return {
    get: () => current,
    set: (next) => {
      if (next === current) return
      const old = current?.entries
      const entries = new Map(
        [...(next?.entries ?? [])].map(([id, entry]) => {
          const before = old?.get(id)
          return [id, before && looksSame(before, entry) ? before : entry]
        }),
      )
      current = next && { ...next, entries }
      for (const listener of listeners) listener()
    },
    subscribe: (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
  }
}

export const usePreview = ({ subscribe, get }: PreviewStore): BarPreview | null => useSyncExternalStore(subscribe, get)

/** Renders again only when the preview of this one task changes. */
export const usePreviewEntry = ({ subscribe, get }: PreviewStore, id: TaskId): ScheduledTask | undefined =>
  useSyncExternalStore(subscribe, () => get()?.entries.get(id))
