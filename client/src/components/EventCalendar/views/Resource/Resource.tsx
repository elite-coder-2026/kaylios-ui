import { useMemo } from 'react'
import { groupByResource } from '../../core/resourceColumns'
import { ColumnGrid } from '../TimeGrid/ColumnGrid'
import type { GridColumn } from '../TimeGrid/TimeGrid.types'
import type { ResourceProps } from './Resource.types'

const HINT =
  'Use left and right to move between resources, up and down to move between all-day events and the schedule, and ' +
  'Enter to go to the events of a resource. Press N on a resource to create an event, and M on an event to move it.'

/** One day, with a column for each resource and one for events without any. */
export const Resource = <TMeta,>({ resources, ...props }: ResourceProps<TMeta>) => {
  const { date, entries } = props
  const columns = useMemo(
    () =>
      groupByResource(entries, resources).map(
        ({ id, name, color, entries: own }): GridColumn<TMeta> => ({
          date,
          resourceId: id,
          heading: name,
          label: name,
          color,
          entries: own,
        }),
      ),
    [date, entries, resources],
  )
  return <ColumnGrid {...props} columns={columns} hint={HINT} />
}
