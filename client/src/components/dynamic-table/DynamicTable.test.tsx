import { fireEvent, render, screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { DynamicTable } from './DynamicTable'
import { parseTable } from './tableModel'

const bodyColumn = (index = 0): (string | null | undefined)[] =>
  within(screen.getByRole('table'))
    .getAllByRole('row')
    .filter((row) => row.closest('tbody'))
    .map((row) => row.querySelectorAll('td')[index]?.textContent)

const sortBy = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

const text = (key: string, extra: object = {}) => ({ key, label: key, type: 'text', ...extra })
const toRows = (values: readonly unknown[]) => values.map((v, index) => ({ id: index + 1, v }))

const errorFor = (columns: unknown, rows: unknown = []) => {
  const result = parseTable({ columns, rows, rowKey: 'id', pageSize: 25, locale: 'en-US' })
  return result.ok ? null : result.error
}

describe('headers', () => {
  it('spans uneven groups and never merges same-named subgroups under different parents', () => {
    render(
      <DynamicTable
        title="Spans"
        rowKey="id"
        rows={[]}
        columns={[
          text('id'),
          text('a', { group: ['North', 'Totals'] }),
          text('b', { group: ['North', 'Totals'] }),
          text('c', { group: ['South', 'Totals'] }),
          text('d', { group: ['South'] }),
        ]}
      />,
    )
    const spans = [...document.querySelectorAll('thead tr')].map((row) =>
      [...row.querySelectorAll('th')].map((th) => [th.textContent, th.colSpan, th.rowSpan, th.scope]),
    )
    expect(spans).toEqual([
      [['id', 1, 3, 'col'], ['North', 2, 1, 'colgroup'], ['South', 2, 1, 'colgroup']],
      [['Totals', 2, 1, 'colgroup'], ['Totals', 1, 1, 'colgroup'], ['d', 1, 2, 'col']],
      [['a', 1, 1, 'col'], ['b', 1, 1, 'col'], ['c', 1, 1, 'col']],
    ])
  })
})

describe('sorting', () => {
  const cases = [
    { type: 'text', values: ['item 10', 'item 2', 'Item 1'], sorted: ['Item 1', 'item 2', 'item 10'] },
    { type: 'number', values: ['10', 9.5, '-3'], sorted: ['-3', '9.5', '10'] },
    { type: 'currency', extra: { currency: 'USD' }, values: [20, '3.5', 100], sorted: ['$3.50', '$20.00', '$100.00'] },
    { type: 'date', values: ['2026-03-01', '2025-12-31'], sorted: ['Dec 31, 2025', 'Mar 1, 2026'] },
    { type: 'boolean', values: [true, false], sorted: ['No', 'Yes'] },
    {
      type: 'enum',
      extra: { options: [{ value: 'z', label: 'Low' }, { value: 'a', label: 'High' }] },
      values: ['a', 'z'],
      sorted: ['Low', 'High'],
    },
  ]

  it.each(cases)('orders $type and keeps empty cells last both ways', ({ type, extra, values, sorted }) => {
    render(
      <DynamicTable
        title="Sort"
        rowKey="id"
        locale="en-US"
        columns={[{ key: 'v', label: 'Value', type, ...extra }]}
        rows={[{ id: 'none' }, ...toRows(values), { id: 'null', v: null }, { id: 'blank', v: '' }]}
      />,
    )
    const header = screen.getByRole('columnheader')
    const original = bodyColumn()
    expect(header.getAttribute('aria-sort')).toBe('none')
    sortBy('Value')
    expect(header.getAttribute('aria-sort')).toBe('ascending')
    expect(bodyColumn()).toEqual([...sorted, '—', '—', '—'])
    sortBy('Value')
    expect(header.getAttribute('aria-sort')).toBe('descending')
    expect(bodyColumn()).toEqual([...sorted.toReversed(), '—', '—', '—'])
    sortBy('Value')
    expect(header.getAttribute('aria-sort')).toBe('none')
    expect(bodyColumn()).toEqual(original)
  })

  it('orders datetimes by instant, not by text', () => {
    render(
      <DynamicTable
        title="Sort"
        rowKey="id"
        locale="en-US"
        columns={[{ key: 'v', label: 'Value', type: 'datetime', timeZone: 'America/Chicago' }]}
        rows={toRows(['2026-01-01T09:00:00+09:00', '2026-01-01T01:00:00-05:00', '2026-01-01T03:00Z', null])}
      />,
    )
    sortBy('Value')
    const cells = bodyColumn().map((value) => value?.replace(/\s/g, ' '))
    expect(cells[0]).toContain('Dec 31, 2025, 6:00 PM')
    expect(cells[1]).toContain('Dec 31, 2025, 9:00 PM')
    expect(cells[2]).toContain('Jan 1, 2026, 12:00 AM')
    expect(cells[3]).toBe('—')
  })

  it('is stable in both directions', () => {
    render(
      <DynamicTable
        title="Stable"
        rowKey="id"
        columns={[text('name', { sortable: false }), text('v')]}
        rows={['a', 'b', 'c'].map((name) => ({ id: name, name, v: 'same' }))}
      />,
    )
    expect(screen.queryByRole('button', { name: 'name' })).toBeNull()
    sortBy('v')
    expect(bodyColumn()).toEqual(['a', 'b', 'c'])
    sortBy('v')
    expect(bodyColumn()).toEqual(['a', 'b', 'c'])
  })
})

describe('validation', () => {
  const column = (type: string, extra: object = {}) => [{ key: 'v', label: 'V', type, ...extra }]

  it.each([
    ['non-array columns', {}, [], 'columns: expected an array'],
    ['no columns', [], [], 'columns: expected at least one column'],
    ['duplicate column keys', [text('a'), text('a')], [], 'columns[1].key: duplicate key "a"'],
    ['unknown types', column('money'), [], 'columns[0].type: unknown type "money"'],
    ['inherited type names', column('toString'), [], 'columns[0].type: unknown type "toString"'],
    ['bad currency', column('currency', { currency: 'ZZZ' }), [], 'columns[0].currency: expected an ISO 4217 code, got "ZZZ"'],
    ['missing currency', column('currency'), [], 'columns[0].currency: expected a non-empty string'],
    ['bad time zone', column('datetime', { timeZone: 'Mars/Base' }), [], 'columns[0].timeZone: expected an IANA time zone, got "Mars/Base"'],
    ['missing enum options', column('enum'), [], 'columns[0].options: expected a non-empty array'],
    ['bad fraction digits', column('number', { maximumFractionDigits: -1 }), [], 'columns[0].maximumFractionDigits: expected an integer from 0 to 20'],
    ['bad group', column('text', { group: ['A', 3] }), [], 'columns[0].group[1]: expected a non-empty string'],
    ['non-array rows', column('text'), null, 'rows: expected an array'],
    ['non-object rows', column('text'), ['x'], 'rows[0]: expected an object'],
    ['duplicate row ids', column('text'), [{ id: 1 }, { id: '1' }], 'rows[1].id: duplicate row id "1"'],
    ['missing row ids', column('text'), [{}], 'rows[0].id: expected a non-empty string or finite number as the row id'],
    ['non-string text', column('text'), toRows([5]), 'rows[0].v: expected a string'],
    ['impossible dates', column('date'), toRows([null, '2026-02-30']), 'rows[1].v: expected a real calendar date'],
    ['datetimes without offset', column('datetime'), toRows(['2026-01-01T10:00']), 'rows[0].v: expected an ISO 8601 date and time with a UTC offset'],
    ['impossible datetimes', column('datetime'), toRows(['2026-02-30T10:00Z']), 'rows[0].v: expected a real calendar date'],
    ['long numbers', column('number'), toRows(['1234567890.123456']), 'rows[0].v: expected at most 15 significant digits'],
    ['non-finite numbers', column('number'), toRows([Infinity]), 'rows[0].v: expected a finite number or decimal string'],
    ['exponent strings', column('number'), toRows(['1e3']), 'rows[0].v: expected a finite number or decimal string'],
    ['non-booleans', column('boolean'), toRows(['yes']), 'rows[0].v: expected a boolean'],
    ['undeclared enum values', column('enum', { options: [{ value: 'a', label: 'A' }] }), toRows(['b']), 'rows[0].v: expected one of "a"'],
  ])('rejects %s', (_, columns, rows, message) => {
    expect(errorFor(columns, rows)).toBe(message)
  })

  it('shows the error in the card', () => {
    render(<DynamicTable title="Bad" rowKey="id" columns={column('date')} rows={toRows(['2026-02-30'])} />)
    expect(screen.getByRole('alert').textContent).toBe('rows[0].v: expected a real calendar date')
    expect(screen.queryByRole('table')).toBeNull()
  })

  it('ignores inherited values', () => {
    const row: unknown = Object.assign(Object.create({ v: 'inherited' }), { id: 1 })
    render(
      <DynamicTable title="Own" rowKey="id" columns={[text('v'), text('constructor')]} rows={[row]} />,
    )
    expect([bodyColumn(0), bodyColumn(1)]).toEqual([['—'], ['—']])
  })
})

describe('paging and prop changes', () => {
  const columns = [{ key: 'v', label: 'Value', type: 'number' }]
  const many = toRows([5, 4, 3, 2, 1])

  it('sorts the full row set before paging', () => {
    render(<DynamicTable title="Pages" rowKey="id" columns={columns} rows={many} pageSize={2} />)
    fireEvent.click(screen.getByRole('button', { name: 'Next' }))
    expect(bodyColumn()).toEqual(['3', '2'])
    sortBy('Value')
    expect(bodyColumn()).toEqual(['1', '2'])
    expect(screen.getByRole('status').textContent).toBe('1–2 of 5')
  })

  it('clamps the page when rows shrink', () => {
    const { rerender } = render(
      <DynamicTable title="Pages" rowKey="id" columns={columns} rows={many} pageSize={2} />,
    )
    const next = screen.getByRole('button', { name: 'Next' })
    fireEvent.click(next)
    fireEvent.click(next)
    fireEvent.click(next)
    expect(screen.getByRole('status').textContent).toBe('5–5 of 5')
    rerender(<DynamicTable title="Pages" rowKey="id" columns={columns} rows={many.slice(0, 3)} pageSize={2} />)
    expect(screen.getByRole('status').textContent).toBe('3–3 of 3')
    rerender(<DynamicTable title="Pages" rowKey="id" columns={columns} rows={[]} pageSize={2} />)
    expect(screen.getByRole('status').textContent).toBe('0 rows')
  })

  it('drops the sort for good when its column is removed', () => {
    const rows = [{ id: 1, v: 2, w: 'x' }, { id: 2, v: 1, w: 'y' }]
    const both = [...columns, text('w')]
    const { rerender } = render(<DynamicTable title="T" rowKey="id" columns={both} rows={rows} />)
    sortBy('Value')
    expect(bodyColumn(1)).toEqual(['y', 'x'])
    rerender(<DynamicTable title="T" rowKey="id" columns={[text('w')]} rows={rows} />)
    expect(bodyColumn()).toEqual(['x', 'y'])
    rerender(<DynamicTable title="T" rowKey="id" columns={both} rows={rows} />)
    expect(bodyColumn(1)).toEqual(['x', 'y'])
  })
})
