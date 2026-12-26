export type AreaKind = 'allDay' | 'time'

/** The area of a cell in a grid of columns. Resource columns share a date, so their areas are numbered. */
export const areaOf = (kind: AreaKind, column: number | null): string => (column === null ? kind : `${kind}-${column}`)

export const parseArea = (area: string): { kind: string; column: number | null } => {
  const [kind = '', column] = area.split('-')
  return { kind, column: column === undefined ? null : Number(column) }
}
