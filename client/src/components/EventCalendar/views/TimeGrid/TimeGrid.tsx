import { useMemo } from 'react'
import { useSettings } from '../../state/settings'
import { ColumnGrid } from './ColumnGrid'
import type { GridColumn, TimeGridProps } from './TimeGrid.types'

const HINT =
  'Use left and right to move between days, up and down to move between all-day events and the schedule, and Enter to ' +
  'go to the events of a day. Press N on a day to create an event, and M on an event to move it.'

/** The week and day views: days side by side on one time axis. */
export const TimeGrid = <TMeta,>({ dates, ...props }: TimeGridProps<TMeta>) => {
  const { dates: names, formats } = useSettings()
  const { entries } = props
  const columns = useMemo(
    () =>
      dates.map(
        (date): GridColumn<TMeta> => ({ date, heading: formats.dayName(date), label: names.formatFull(date), entries }),
      ),
    [dates, entries, formats, names],
  )
  return <ColumnGrid {...props} columns={columns} hint={HINT} />
}
