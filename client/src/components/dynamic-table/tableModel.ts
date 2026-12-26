export type CellValue = string | number | null
export type SortDirection = 'ascending' | 'descending'
export type Formatter = (value: string | number) => string

export interface SortState {
  key: string
  direction: SortDirection
}

type Parsed = { ok: true; value: string | number } | { ok: false; expected: string }

/** How one column reads, orders and shows its values. Numeric values sort by subtraction. */
interface ColumnCodec {
  align: 'start' | 'end'
  parse: (raw: unknown) => Parsed
  createFormatter: (locale: string | undefined) => Formatter
}

export interface TableColumn extends ColumnCodec {
  key: string
  label: string
  type: ColumnType
  group: readonly string[]
  sortable: boolean
}

export interface TableRow {
  id: string
  /** One value per column, in column order. */
  cells: readonly CellValue[]
}

export interface TableModel {
  columns: readonly TableColumn[]
  rows: readonly TableRow[]
}

export type TableResult = { ok: true; model: TableModel } | { ok: false; error: string }

export type HeaderCell =
  | { kind: 'group'; id: string; label: string; colSpan: number }
  | { kind: 'column'; id: string; column: TableColumn; rowSpan: number }

type UnknownRecord = Record<string, unknown>

class TableInputError extends Error {}

const fail = (path: string, message: string): never => {
  throw new TableInputError(`${path}: ${message}`)
}

const isRecord = (value: unknown): value is UnknownRecord =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const readOwn = (record: UnknownRecord, key: string): unknown =>
  Object.hasOwn(record, key) ? record[key] : undefined

const joinPath = (base: string, key: string): string =>
  /^[A-Za-z_$][\w$]*$/.test(key) ? `${base}.${key}` : `${base}[${JSON.stringify(key)}]`

const readText = (record: UnknownRecord, key: string, path: string): string => {
  const value = readOwn(record, key)
  return typeof value === 'string' && value.trim() !== ''
    ? value
    : fail(joinPath(path, key), 'expected a non-empty string')
}

const valid = (value: string | number): Parsed => ({ ok: true, value })
const invalid = (expected: string): Parsed => ({ ok: false, expected })

const MAX_SIGNIFICANT_DIGITS = 15

const parseNumber = (raw: unknown): Parsed => {
  if (typeof raw === 'number' && Number.isFinite(raw)) return valid(raw)
  if (typeof raw !== 'string' || !/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(raw)) {
    return invalid('expected a finite number or decimal string')
  }
  const digits = raw.replace(/[^\d]/g, '').replace(/^0+/, '')
  return digits.length > MAX_SIGNIFICANT_DIGITS
    ? invalid(`expected at most ${MAX_SIGNIFICANT_DIGITS} significant digits`)
    : valid(Number(raw))
}

const parseCalendarDate = (text: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null
  const date = new Date(`${text}T00:00:00Z`)
  // Some engines roll 2026-02-30 into March, so the date must survive a round trip.
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === text
    ? date.getTime()
    : null
}

const parseDate = (raw: unknown): Parsed => {
  if (typeof raw !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    return invalid('expected a date as YYYY-MM-DD')
  }
  const time = parseCalendarDate(raw)
  return time === null ? invalid('expected a real calendar date') : valid(time)
}

const DATETIME =
  /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.(\d+))?)?(?:Z|([+-])(\d{2}):(\d{2}))$/

const parseDateTime = (raw: unknown): Parsed => {
  const match = typeof raw === 'string' ? DATETIME.exec(raw) : null
  if (!match) return invalid('expected an ISO 8601 date and time with a UTC offset')
  const [, date = '', hour, minute, second = '0', fraction = '', sign, offsetHour = '0', offsetMinute = '0'] =
    match
  const day = parseCalendarDate(date)
  if (day === null) return invalid('expected a real calendar date')
  const clock = [Number(hour), Number(minute), Number(second)] as const
  if (clock[0] > 23 || clock[1] > 59 || clock[2] > 59) return invalid('expected a real time of day')
  if (Number(offsetHour) > 23 || Number(offsetMinute) > 59) return invalid('expected a real UTC offset')
  const offset = (Number(offsetHour) * 60 + Number(offsetMinute)) * (sign === '-' ? -1 : 1)
  const seconds = clock[0] * 3600 + (clock[1] - offset) * 60 + clock[2]
  return valid(day + seconds * 1000 + Number(fraction.slice(0, 3).padEnd(3, '0')))
}

const readFractionDigits = (column: UnknownRecord, path: string): number | undefined => {
  const value = readOwn(column, 'maximumFractionDigits')
  if (value === undefined) return undefined
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 20
    ? value
    : fail(joinPath(path, 'maximumFractionDigits'), 'expected an integer from 0 to 20')
}

const readCurrency = (column: UnknownRecord, path: string): string => {
  const currency = readText(column, 'currency', path)
  return Intl.supportedValuesOf('currency').includes(currency)
    ? currency
    : fail(joinPath(path, 'currency'), `expected an ISO 4217 code, got ${JSON.stringify(currency)}`)
}

const readTimeZone = (column: UnknownRecord, path: string): string => {
  if (readOwn(column, 'timeZone') === undefined) return 'UTC'
  const timeZone = readText(column, 'timeZone', path)
  try {
    // Intl also accepts raw offsets such as +05:00, which are not IANA names.
    if (!/^[+-]/.test(timeZone)) {
      new Intl.DateTimeFormat('en', { timeZone })
      return timeZone
    }
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
  }
  return fail(joinPath(path, 'timeZone'), `expected an IANA time zone, got ${JSON.stringify(timeZone)}`)
}

const readEnumOptions = (column: UnknownRecord, path: string) => {
  const optionsPath = joinPath(path, 'options')
  const raw = readOwn(column, 'options')
  if (!Array.isArray(raw) || raw.length === 0) return fail(optionsPath, 'expected a non-empty array')
  const labels: string[] = []
  const order = new Map<string, number>()
  for (let index = 0; index < raw.length; index += 1) {
    const option: unknown = raw[index]
    const optionPath = `${optionsPath}[${index}]`
    if (!isRecord(option)) return fail(optionPath, 'expected an object')
    const value = readText(option, 'value', optionPath)
    if (order.has(value)) fail(`${optionPath}.value`, `duplicate value ${JSON.stringify(value)}`)
    order.set(value, index)
    labels.push(readText(option, 'label', optionPath))
  }
  return { labels, order }
}

const numberCodec = (format: Intl.NumberFormatOptions): ColumnCodec => ({
  align: 'end',
  parse: parseNumber,
  createFormatter: (locale) => {
    const formatter = new Intl.NumberFormat(locale, format)
    return (value) => formatter.format(Number(value))
  },
})

const timeCodec = (parse: ColumnCodec['parse'], format: Intl.DateTimeFormatOptions): ColumnCodec => ({
  align: 'start',
  parse,
  createFormatter: (locale) => {
    const formatter = new Intl.DateTimeFormat(locale, format)
    return (value) => formatter.format(Number(value))
  },
})

/** Every column type. Each entry validates its own options and returns the codec for the column. */
const columnTypes = {
  text: () => ({
    align: 'start',
    parse: (raw) => (typeof raw === 'string' ? valid(raw) : invalid('expected a string')),
    createFormatter: () => String,
  }),
  number: (column, path) => numberCodec({ maximumFractionDigits: readFractionDigits(column, path) }),
  currency: (column, path) => numberCodec({ style: 'currency', currency: readCurrency(column, path) }),
  date: () =>
    timeCodec(parseDate, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }),
  datetime: (column, path) =>
    timeCodec(parseDateTime, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      timeZoneName: 'short',
      timeZone: readTimeZone(column, path),
    }),
  boolean: () => ({
    align: 'start',
    parse: (raw) => (typeof raw === 'boolean' ? valid(Number(raw)) : invalid('expected a boolean')),
    createFormatter: () => (value) => (value === 1 ? 'Yes' : 'No'),
  }),
  enum: (column, path) => {
    const { labels, order } = readEnumOptions(column, path)
    return {
      align: 'start',
      // Stored as the declared position, which is also the sort order.
      parse: (raw) => {
        const position = typeof raw === 'string' ? order.get(raw) : undefined
        return position === undefined
          ? invalid(`expected one of ${[...order.keys()].map((value) => JSON.stringify(value)).join(', ')}`)
          : valid(position)
      },
      createFormatter: () => (value) => labels[Number(value)] ?? '',
    }
  },
} satisfies Record<string, (column: UnknownRecord, path: string) => ColumnCodec>

export type ColumnType = keyof typeof columnTypes

const isColumnType = (value: string): value is ColumnType => Object.hasOwn(columnTypes, value)

const parseGroup = (raw: unknown, path: string): readonly string[] => {
  if (raw === undefined) return []
  if (!Array.isArray(raw)) return fail(path, 'expected an array of strings')
  return Array.from(raw, (label: unknown, index) =>
    typeof label === 'string' && label.trim() !== ''
      ? label
      : fail(`${path}[${index}]`, 'expected a non-empty string'),
  )
}

const parseColumn = (raw: unknown, path: string): TableColumn => {
  if (!isRecord(raw)) return fail(path, 'expected an object')
  const key = readText(raw, 'key', path)
  const label = readText(raw, 'label', path)
  const type = readText(raw, 'type', path)
  if (!isColumnType(type)) return fail(`${path}.type`, `unknown type ${JSON.stringify(type)}`)
  const sortable = readOwn(raw, 'sortable') ?? true
  if (typeof sortable !== 'boolean') return fail(`${path}.sortable`, 'expected a boolean')
  const group = parseGroup(readOwn(raw, 'group'), `${path}.group`)
  return { key, label, type, group, sortable, ...columnTypes[type](raw, path) }
}

const parseColumns = (raw: unknown): readonly TableColumn[] => {
  if (!Array.isArray(raw)) return fail('columns', 'expected an array')
  if (raw.length === 0) return fail('columns', 'expected at least one column')
  const keys = new Set<string>()
  return Array.from(raw, (item: unknown, index) => {
    const path = `columns[${index}]`
    const column = parseColumn(item, path)
    if (keys.has(column.key)) fail(`${path}.key`, `duplicate key ${JSON.stringify(column.key)}`)
    keys.add(column.key)
    return column
  })
}

const parseCell = (row: UnknownRecord, column: TableColumn, path: string): CellValue => {
  const raw = readOwn(row, column.key)
  if (raw === undefined || raw === null || raw === '') return null
  const parsed = column.parse(raw)
  return parsed.ok ? parsed.value : fail(joinPath(path, column.key), parsed.expected)
}

const parseRows = (
  raw: unknown,
  columns: readonly TableColumn[],
  rowKey: string,
): readonly TableRow[] => {
  if (!Array.isArray(raw)) return fail('rows', 'expected an array')
  const ids = new Set<string>()
  return Array.from(raw, (row: unknown, index) => {
    const path = `rows[${index}]`
    if (!isRecord(row)) return fail(path, 'expected an object')
    const rawId = readOwn(row, rowKey)
    if ((typeof rawId !== 'string' || rawId === '') && !Number.isFinite(rawId)) {
      return fail(joinPath(path, rowKey), 'expected a non-empty string or finite number as the row id')
    }
    const id = String(rawId)
    if (ids.has(id)) fail(joinPath(path, rowKey), `duplicate row id ${JSON.stringify(id)}`)
    ids.add(id)
    return { id, cells: columns.map((column) => parseCell(row, column, path)) }
  })
}

const checkLocale = (locale: string | undefined): void => {
  try {
    Intl.getCanonicalLocales(locale)
  } catch (error) {
    if (!(error instanceof RangeError)) throw error
    fail('locale', `expected a BCP 47 language tag, got ${JSON.stringify(locale)}`)
  }
}

export interface TableInput {
  columns: unknown
  rows: unknown
  rowKey: string
  pageSize: number
  locale: string | undefined
}

/** The trust boundary. Everything past here works with validated values only. */
export const parseTable = (input: TableInput): TableResult => {
  try {
    checkLocale(input.locale)
    if (!Number.isInteger(input.pageSize) || input.pageSize < 1) {
      fail('pageSize', 'expected a positive integer')
    }
    const columns = parseColumns(input.columns)
    return { ok: true, model: { columns, rows: parseRows(input.rows, columns, input.rowKey) } }
  } catch (error) {
    if (error instanceof TableInputError) return { ok: false, error: error.message }
    throw error
  }
}

const sharesGroup = (a: TableColumn, b: TableColumn, level: number): boolean =>
  a.group.length > level &&
  b.group.length > level &&
  a.group.slice(0, level + 1).every((label, index) => label === b.group[index])

/** One array per header row. Adjacent columns share a group cell only when every ancestor matches. */
export const buildHeaderRows = (
  columns: readonly TableColumn[],
): readonly (readonly HeaderCell[])[] => {
  const depth = Math.max(0, ...columns.map((column) => column.group.length)) + 1
  return Array.from({ length: depth }, (_, level) => {
    const cells: HeaderCell[] = []
    columns.forEach((column, index) => {
      const label = column.group[level]
      if (label === undefined) {
        if (column.group.length === level) {
          cells.push({ kind: 'column', id: `column:${column.key}`, column, rowSpan: depth - level })
        }
        return
      }
      const previousColumn = columns[index - 1]
      const previousCell = cells.at(-1)
      if (previousColumn && previousCell?.kind === 'group' && sharesGroup(previousColumn, column, level)) {
        previousCell.colSpan += 1
      } else {
        cells.push({ kind: 'group', id: `group:${column.key}`, label, colSpan: 1 })
      }
    })
    return cells
  })
}

export const nextSort = (current: SortState | null, key: string): SortState | null => {
  if (current?.key !== key) return { key, direction: 'ascending' }
  return current.direction === 'ascending' ? { key, direction: 'descending' } : null
}

export const sortRows = (
  model: TableModel,
  sort: SortState | null,
  locale: string | undefined,
): readonly TableRow[] => {
  const index = sort ? model.columns.findIndex((column) => column.key === sort.key) : -1
  if (!sort || index < 0) return model.rows
  const collator = new Intl.Collator(locale, { numeric: true })
  const sign = sort.direction === 'ascending' ? 1 : -1
  return model.rows.toSorted((left, right) => {
    const a = left.cells[index] ?? null
    const b = right.cells[index] ?? null
    if (a === null || b === null) return Number(a === null) - Number(b === null)
    if (typeof a === 'number' && typeof b === 'number') return sign * (a - b)
    return sign * collator.compare(String(a), String(b))
  })
}
