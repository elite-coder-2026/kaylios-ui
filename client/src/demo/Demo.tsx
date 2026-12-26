import { useState } from 'react'
import styled from 'styled-components'
import { Combobox } from '../components/combobox/Combobox'
import type { Option } from '../components/combobox/comboboxModel'
import type { LoadOptions } from '../components/combobox/useAsyncOptions'
import { DateRangePicker } from '../components/date-range-picker/DateRangePicker'
import type { DateRange } from '../components/date-range-picker/calendarModel'
import { Dialog } from '../components/dialog/Dialog'
import { DynamicTable } from '../components/dynamic-table/DynamicTable'
import { Button } from '../components/shared/styles'
import { emptyCheckState } from '../components/tree-view/treeModel'
import type { TreeNode } from '../components/tree-view/treeModel'
import { TreeView } from '../components/tree-view/TreeView'
import type { LoadChildren } from '../components/tree-view/useTreeLoader'

const Page = styled.main`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: 1.5rem;
  padding: 1rem;
`

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

const invoiceColumns = [
  { key: 'id', label: 'Invoice', type: 'text' },
  { key: 'customer', label: 'Customer', type: 'text', group: ['Account'] },
  { key: 'status', label: 'Status', type: 'enum', group: ['Account'], options: [
    { value: 'draft', label: 'Draft' },
    { value: 'sent', label: 'Sent' },
    { value: 'paid', label: 'Paid' },
  ] },
  { key: 'due', label: 'Due', type: 'date', group: ['Billing', 'Dates'] },
  { key: 'updated', label: 'Updated', type: 'datetime', group: ['Billing', 'Dates'], timeZone: 'America/Chicago' },
  { key: 'total', label: 'Total', type: 'currency', currency: 'USD', group: ['Billing'] },
  { key: 'hours', label: 'Hours', type: 'number', maximumFractionDigits: 1 },
  { key: 'recurring', label: 'Recurring', type: 'boolean', sortable: false },
]

const invoiceRows = Array.from({ length: 120 }, (_, index) => ({
  id: `INV-${index + 1}`,
  customer: `Customer ${(index * 37) % 120}`,
  status: ['draft', 'sent', 'paid'][index % 3],
  due: index % 7 === 0 ? null : `2026-${String((index % 12) + 1).padStart(2, '0')}-15`,
  updated: `2026-01-${String((index % 28) + 1).padStart(2, '0')}T12:00:00Z`,
  total: String(((index * 7919) % 100000) / 100),
  hours: index % 5 === 0 ? '' : (index * 13) % 40,
  recurring: index % 2 === 0,
}))

const places: readonly Option[] = Array.from({ length: 90 }, (_, index) => ({
  id: String(index),
  label: `${['Chicago', 'Boston', 'Denver', 'Austin', 'Seattle'][index % 5] ?? ''} ${index + 1}`,
  disabled: index % 11 === 3,
  ...(index % 4 === 0 && { description: 'Regional office' }),
}))

const loadPlaces: LoadOptions = async ({ query, cursor }) => {
  await wait(300)
  if (query === 'fail') throw new Error('Demo failure')
  const matches = places.filter((place) => place.label.toLowerCase().includes(query.toLowerCase()))
  const start = Number(cursor ?? 0)
  const end = start + 20
  return { options: matches.slice(start, end), nextCursor: end < matches.length ? String(end) : null }
}

const treeRoots: readonly TreeNode[] = [
  {
    id: 'large',
    label: '50,000 files',
    hasChildren: true,
    children: Array.from({ length: 50 }, (_, folder) => ({
      id: `folder-${folder}`,
      label: `Folder ${folder + 1}`,
      hasChildren: true,
      children: Array.from({ length: 999 }, (_file, file) => ({
        id: `file-${folder}-${file}`,
        label: `File ${folder + 1}.${file + 1} with a long name that has to be truncated on narrow screens`,
        hasChildren: false,
        disabled: file === 2,
      })),
    })),
  },
  {
    id: 'flat',
    label: '50,000 in one branch',
    hasChildren: true,
    children: Array.from({ length: 50_000 }, (_, index) => ({
      id: `flat-${index}`,
      label: `Item ${index + 1}`,
      hasChildren: false,
    })),
  },
  { id: 'remote', label: 'Remote folder', hasChildren: true },
  { id: 'broken', label: 'Broken folder', hasChildren: true },
]

const loadBranch: LoadChildren = async ({ id }) => {
  await wait(500)
  if (id === 'broken') throw new Error('Demo failure')
  return ['One', 'Two', 'Three'].map((label) => ({ id: `${id}/${label}`, label, hasChildren: label === 'Two' }))
}

const isMonday = (date: string) => new Date(date).getUTCDay() === 1

export const Demo = () => {
  const [single, setSingle] = useState<Option | null>(null)
  const [multiple, setMultiple] = useState<readonly Option[]>([])
  const [range, setRange] = useState<DateRange>({ start: null, end: null })
  const [checked, setChecked] = useState(emptyCheckState)
  const [firstOpen, setFirstOpen] = useState(false)
  const [secondOpen, setSecondOpen] = useState(false)

  return (
    <Page>
      <DynamicTable title="Invoices" columns={invoiceColumns} rows={invoiceRows} rowKey="id" locale="en-US" />
      <Combobox mode="single" label="Office" loadOptions={loadPlaces} value={single} onChange={setSingle} />
      <Combobox mode="multiple" label="Offices" loadOptions={loadPlaces} value={multiple} onChange={setMultiple} />
      <DateRangePicker label="Stay" value={range} onChange={setRange} isDateDisabled={isMonday} allowDisabledInside />
      <TreeView
        label="Files"
        roots={treeRoots}
        loadChildren={loadBranch}
        checked={checked}
        onCheckedChange={setChecked}
        height={360}
      />
      <div>
        <Button type="button" onClick={() => setFirstOpen(true)}>
          Open dialog
        </Button>
      </div>
      <Dialog
        open={firstOpen}
        onOpenChange={setFirstOpen}
        title="Edit booking"
        description="The body scrolls while the header and footer stay in place."
        footer={
          <>
            <Button type="button" onClick={() => setFirstOpen(false)}>Cancel</Button>
            <Button type="button" onClick={() => setSecondOpen(true)}>Continue</Button>
          </>
        }
      >
        <Combobox mode="single" label="Booking office" loadOptions={loadPlaces} value={single} onChange={setSingle} />
        {Array.from({ length: 14 }, (_, index) => (
          <p key={index}>Paragraph {index + 1} makes the content taller than a phone screen.</p>
        ))}
      </Dialog>
      <Dialog
        open={secondOpen}
        onOpenChange={setSecondOpen}
        role="alertdialog"
        title="Confirm"
        dismissible={false}
        footer={<Button type="button" onClick={() => setSecondOpen(false)}>Done</Button>}
      >
        This one only closes with its button.
      </Dialog>
    </Page>
  )
}
