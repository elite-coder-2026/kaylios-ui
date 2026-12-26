import type { Resource, ResourceId } from '../EventCalendar.types'
import type { CalendarEntry } from './entries'

/** A column of the resource view. The id is null for events without a resource. */
export interface ResourceColumn<TMeta = unknown> {
  id: ResourceId | null
  name: string
  color: string | undefined
  entries: CalendarEntry<TMeta>[]
}

/**
 * One column per resource, and a last one for the rest. An event with several resources is in each of
 * their columns. One whose resources are all unknown counts as unassigned, so that it is not lost.
 */
export const groupByResource = <TMeta>(
  entries: readonly CalendarEntry<TMeta>[],
  resources: readonly Resource[],
): ResourceColumn<TMeta>[] => {
  const columns = new Map<ResourceId, ResourceColumn<TMeta>>()
  for (const { id, name, color } of resources) {
    if (!columns.has(id)) columns.set(id, { id, name, color, entries: [] })
  }
  const unassigned: ResourceColumn<TMeta> = { id: null, name: 'Unassigned', color: undefined, entries: [] }
  for (const entry of entries) {
    const own = [...new Set(entry.occurrence.event.resourceIds)].flatMap((id) => columns.get(id) ?? [])
    for (const column of own.length > 0 ? own : [unassigned]) column.entries.push(entry)
  }
  return [...columns.values(), unassigned]
}

/** The resources of an event after it moves from one column to another. Its other resources stay. */
export const reassign = (
  resourceIds: readonly ResourceId[],
  from: ResourceId | null,
  to: ResourceId | null,
): ResourceId[] => {
  if (from === to) return [...resourceIds]
  const replaced = from === null ? [...resourceIds, to] : resourceIds.map((id) => (id === from ? to : id))
  return [...new Set(replaced)].filter((id) => id !== null)
}
