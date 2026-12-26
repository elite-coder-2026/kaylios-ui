import type { ReactNode } from 'react'
import { monthGrid } from './calendarModel'
import type { CalendarLocale, IsoDate } from './calendarModel'
import { Grid, MonthHeader, MonthTitle } from './DateRangePicker.styles'

export interface ShownRange {
  start: IsoDate
  end: IsoDate
  /** True while the end is only a hover or focus preview. */
  pending: boolean
}

interface CalendarMonthProps {
  id: string
  month: IsoDate
  locale: CalendarLocale
  range: ShownRange | null
  /** The one date in the tab order. */
  tabbableDate: IsoDate
  today: IsoDate
  isUnavailable: (date: IsoDate) => boolean
  onPick: (date: IsoDate) => void
  onHover: (date: IsoDate | null) => void
  children?: ReactNode
}

type Position = 'start' | 'end' | 'both' | 'inside' | 'preview'

const positionIn = (date: IsoDate, range: ShownRange | null): Position | undefined => {
  if (!range || date < range.start || date > range.end) return undefined
  if (range.start === range.end) return 'both'
  if (date === range.start) return 'start'
  if (date === range.end) return 'end'
  return range.pending ? 'preview' : 'inside'
}

const spokenPositions: Record<Position, string> = {
  start: 'range start',
  end: 'range end',
  both: 'range start and end',
  inside: 'in range',
  preview: 'in range preview',
}

export const CalendarMonth = ({
  id,
  month,
  locale,
  range,
  tabbableDate,
  today,
  isUnavailable,
  onPick,
  onHover,
  children,
}: CalendarMonthProps) => {
  const titleId = `${id}-${month}`
  return (
    <div>
      <MonthHeader>
        {children}
        <MonthTitle id={titleId} style={{ gridRow: 1 }}>
          {locale.formatMonth(month)}
        </MonthTitle>
      </MonthHeader>
      <Grid
        role="grid"
        aria-labelledby={titleId}
        aria-multiselectable="true"
        onPointerLeave={() => onHover(null)}
      >
        <thead>
          <tr>
            {locale.weekdays.map(({ short, long }) => (
              <th key={long} scope="col" abbr={long}>
                {short}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {monthGrid(month, locale.firstDay).map((week, weekIndex) => (
            <tr key={week.find((date) => date !== null) ?? weekIndex}>
              {week.map((date, weekday) => {
                if (date === null) return <td key={locale.weekdays[weekday]?.long} />
                const position = positionIn(date, range)
                const unavailable = isUnavailable(date)
                const label = [
                  locale.formatFull(date),
                  date === today ? 'today' : null,
                  position ? spokenPositions[position] : null,
                  unavailable ? 'unavailable' : null,
                ]
                return (
                  <td
                    key={date}
                    role="gridcell"
                    tabIndex={date === tabbableDate ? 0 : -1}
                    aria-label={label.filter((part) => part !== null).join(', ')}
                    aria-selected={position !== undefined && position !== 'preview'}
                    aria-disabled={unavailable || undefined}
                    aria-current={date === today ? 'date' : undefined}
                    data-date={date}
                    data-range={position}
                    onClick={() => onPick(date)}
                    onPointerEnter={() => onHover(date)}
                  >
                    {Number(date.slice(8))}
                  </td>
                )
              })}
            </tr>
          ))}
        </tbody>
      </Grid>
    </div>
  )
}
