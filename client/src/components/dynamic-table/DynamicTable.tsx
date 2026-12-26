import { memo, useId, useMemo, useRef, useState } from 'react'
import { Button } from '../shared/styles'
import {
  Card,
  EmptyValue,
  ErrorMessage,
  Footer,
  Pager,
  ScrollRegion,
  SortButton,
  SortIcon,
  Table,
  Title,
} from './DynamicTable.styles'
import { buildHeaderRows, nextSort, parseTable, sortRows } from './tableModel'
import type { Formatter, HeaderCell, SortDirection, SortState, TableColumn, TableRow } from './tableModel'

export interface DynamicTableProps {
  title: string
  columns: unknown
  rows: unknown
  /** The field holding each row's unique id. */
  rowKey: string
  pageSize?: number
  locale?: string
}

interface FormattedColumn {
  key: string
  align: TableColumn['align']
  format: Formatter
}

const sortIcons: Record<SortDirection, string> = { ascending: '▲', descending: '▼' }

const Row = memo(({ row, columns }: { row: TableRow; columns: readonly FormattedColumn[] }) => (
  <tr>
    {columns.map((column, index) => {
      const value = row.cells[index] ?? null
      return (
        <td key={column.key} data-align={column.align}>
          {value === null ? <EmptyValue>—</EmptyValue> : column.format(value)}
        </td>
      )
    })}
  </tr>
))
Row.displayName = 'Row'

const Header = ({
  cell,
  sort,
  onSort,
}: {
  cell: HeaderCell
  sort: SortState | null
  onSort: (key: string) => void
}) => {
  if (cell.kind === 'group') {
    return (
      <th scope="colgroup" colSpan={cell.colSpan}>
        {cell.label}
      </th>
    )
  }
  const { column, rowSpan } = cell
  if (!column.sortable) {
    return (
      <th scope="col" rowSpan={rowSpan} data-align={column.align}>
        {column.label}
      </th>
    )
  }
  const direction = sort?.key === column.key ? sort.direction : null
  return (
    <th scope="col" rowSpan={rowSpan} data-align={column.align} aria-sort={direction ?? 'none'}>
      <SortButton type="button" onClick={() => onSort(column.key)}>
        {column.label}
        <SortIcon aria-hidden="true">{direction ? sortIcons[direction] : ''}</SortIcon>
      </SortButton>
    </th>
  )
}

export const DynamicTable = ({
  title,
  columns,
  rows,
  rowKey,
  pageSize = 25,
  locale,
}: DynamicTableProps) => {
  const titleId = useId()
  const regionRef = useRef<HTMLDivElement>(null)
  const [requestedSort, setSort] = useState<SortState | null>(null)
  const [requestedPage, setPage] = useState(0)

  const result = useMemo(
    () => parseTable({ columns, rows, rowKey, pageSize, locale }),
    [columns, rows, rowKey, pageSize, locale],
  )
  const model = result.ok ? result.model : null

  const sortIsStale =
    model !== null &&
    requestedSort !== null &&
    !model.columns.some((column) => column.sortable && column.key === requestedSort.key)
  // Dropped for good, so the sort does not come back if the column does.
  if (sortIsStale) setSort(null)
  const sort = sortIsStale ? null : requestedSort

  const headerRows = useMemo(() => (model ? buildHeaderRows(model.columns) : []), [model])
  const formattedColumns = useMemo(
    () =>
      (model?.columns ?? []).map((column) => ({
        key: column.key,
        align: column.align,
        format: column.createFormatter(locale),
      })),
    [model, locale],
  )
  const sortedRows = useMemo(() => (model ? sortRows(model, sort, locale) : []), [model, sort, locale])

  if (!result.ok) {
    return (
      <Card aria-labelledby={titleId}>
        <Title id={titleId}>{title}</Title>
        <ErrorMessage role="alert">{result.error}</ErrorMessage>
      </Card>
    )
  }

  const total = sortedRows.length
  const lastPage = Math.max(0, Math.ceil(total / pageSize) - 1)
  const page = Math.min(requestedPage, lastPage)
  const start = page * pageSize
  const visibleRows = sortedRows.slice(start, start + pageSize)

  const goToPage = (next: number) => {
    if (next < 0 || next > lastPage) return
    setPage(next)
    if (regionRef.current) regionRef.current.scrollTop = 0
  }

  const handleSort = (key: string) => {
    setSort(nextSort(sort, key))
    goToPage(0)
  }

  return (
    <Card aria-labelledby={titleId}>
      <Title id={titleId}>{title}</Title>
      <ScrollRegion ref={regionRef} role="region" aria-labelledby={titleId} tabIndex={0}>
        <Table aria-labelledby={titleId}>
          <thead>
            {headerRows.map((cells) => (
              <tr key={cells.map((cell) => cell.id).join('|')}>
                {cells.map((cell) => (
                  <Header key={cell.id} cell={cell} sort={sort} onSort={handleSort} />
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {visibleRows.map((row) => (
              <Row key={row.id} row={row} columns={formattedColumns} />
            ))}
            {total === 0 && (
              <tr>
                <td colSpan={formattedColumns.length}>No rows</td>
              </tr>
            )}
          </tbody>
        </Table>
      </ScrollRegion>
      <Footer>
        <span role="status">
          {total === 0 ? '0 rows' : `${start + 1}–${start + visibleRows.length} of ${total}`}
        </span>
        <Pager>
          {/* aria-disabled keeps keyboard focus on the button at the first and last page. */}
          <Button type="button" aria-disabled={page === 0} onClick={() => goToPage(page - 1)}>
            Previous
          </Button>
          <Button type="button" aria-disabled={page === lastPage} onClick={() => goToPage(page + 1)}>
            Next
          </Button>
        </Pager>
      </Footer>
    </Card>
  )
}
