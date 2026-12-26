import type { Dependency, DependencyType, TaskId } from '../engine/types.ts'
import { formatLag, parseLag } from './durationText'
import type { ParsedText } from './durationText'
import type { TaskTree } from './tree'

export interface Predecessor {
  fromId: TaskId
  type: DependencyType
  lagMinutes: number
}

const ENTRY = /^(\d+)\s*(FS|SS|FF|SF)?\s*(?:([+\-−])\s*(\d+(?:\.\d+)?)\s*(m|h|d)?)?$/i
const TYPES: Record<string, DependencyType> = { FS: 'FS', SS: 'SS', FF: 'FF', SF: 'SF' }

/** Reads row numbers such as `4FS+2d, 7SS`. The type defaults to FS, and the unit to days. */
export const parsePredecessors = (text: string, { rows }: TaskTree, dayMinutes: number): ParsedText<Predecessor[]> => {
  const found: Predecessor[] = []
  for (const part of text.split(/[,;]/).map((entry) => entry.trim())) {
    if (part === '') continue
    const match = ENTRY.exec(part)
    if (!match) return { ok: false, message: `“${part}” is not a row number like 4, 4FS+2d or 7SS.` }
    const [, number = '', type = 'FS', sign = '+', amount = '0', unit = 'd'] = match
    const row = rows[Number(number) - 1]
    if (!row) return { ok: false, message: `There is no row ${number}.` }
    found.push({
      fromId: row.task.id,
      type: TYPES[type.toUpperCase()] ?? 'FS',
      lagMinutes: parseLag(sign, amount, unit, dayMinutes) || 0,
    })
  }
  return { ok: true, value: found }
}

/** The opposite of `parsePredecessors`, in the order of the rows. */
export const formatPredecessors = (links: readonly Dependency[], { rowOf }: TaskTree, dayMinutes: number): string =>
  links
    .map(({ fromId, type, lagMinutes }) => ({ number: rowOf.get(fromId)?.number ?? 0, type, lagMinutes }))
    .sort((a, b) => a.number - b.number)
    .map(({ number, type, lagMinutes }) => `${number}${type}${formatLag(lagMinutes, dayMinutes)}`)
    .join(', ')
