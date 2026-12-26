import { useId, useMemo, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { addDays, addMonths, monthOf } from '../../../date-range-picker/calendarModel'
import { DayLanes } from '../../components/DayLanes/DayLanes'
import type { LaneItem } from '../../components/DayLanes/DayLanes.types'
import { DayPopover } from '../../components/DayPopover/DayPopover'
import type { GridPoint } from '../../core/dragMath'
import { assignLanes, limitLanes } from '../../core/monthLanes'
import { skipHidden, visibleDates } from '../../core/navigation'
import { datesBetween } from '../../core/ranges'
import { isRightToLeft } from '../../hooks/isRightToLeft'
import { pageScrollArea } from '../../hooks/autoScroll'
import type { ScreenPoint } from '../../hooks/autoScroll'
import { useDrag } from '../../hooks/useDrag'
import { cellKey, useGridCursor } from '../../hooks/useGridCursor'
import type { CellPosition } from '../../hooks/useGridCursor'
import { selectWeekdayNames } from '../../state/selectors'
import { useSettings } from '../../state/settings'
import { useDayPopover } from '../useDayPopover'
import * as S from './Month.styles'
import type { MonthProps } from './Month.types'

const AREA = 'day'
/** Where a new timed event starts when an all-day event is switched to timed. */
const DEFAULT_MINUTES = 9 * 60

export const Month = <TMeta,>({
  view,
  date,
  title,
  range,
  entries,
  hiddenWeekdays,
  interaction,
  onDateChange,
  renderEvent,
}: MonthProps<TMeta>) => {
  const { dates: names, today, weekStartsOn } = useSettings()
  const hintId = useId()
  const gridRef = useRef<HTMLDivElement>(null)
  const { openDay, toggleDay, closeDay } = useDayPopover()

  const weeks = useMemo(() => {
    const items = entries.map((entry): LaneItem<TMeta> => ({ ...entry.dates, entry }))
    const days = datesBetween(range.startDate, range.endDate)
    return Array.from({ length: days.length / 7 }, (_, index) => {
      const dates = visibleDates(days.slice(index * 7, index * 7 + 7), hiddenWeekdays)
      const segments = assignLanes(items, dates)
      return { dates, segments, lanes: limitLanes(segments, dates.length, S.MAX_LANES) }
    })
  }, [entries, range, hiddenWeekdays])

  const getTarget = (event: KeyboardEvent, from: CellPosition): CellPosition | null => {
    const forward = isRightToLeft(event.currentTarget) ? -1 : 1
    const week = weeks.find(({ dates }) => dates.includes(from.date))?.dates ?? []
    const to = (target: string, direction: 1 | -1): CellPosition => ({
      area: AREA,
      date: skipHidden(target, direction, hiddenWeekdays),
    })
    switch (event.key) {
      case 'ArrowRight':
        return to(addDays(from.date, forward), forward)
      case 'ArrowLeft':
        return to(addDays(from.date, -forward), forward === 1 ? -1 : 1)
      case 'ArrowDown':
        return to(addDays(from.date, 7), 1)
      case 'ArrowUp':
        return to(addDays(from.date, -7), -1)
      case 'Home':
        return to(week[0] ?? from.date, 1)
      case 'End':
        return to(week.at(-1) ?? from.date, -1)
      case 'PageDown':
        return to(addMonths(from.date, 1), 1)
      case 'PageUp':
        return to(addMonths(from.date, -1), -1)
      default:
        return null
    }
  }

  const visible = weeks.flatMap(({ dates }) => dates)
  const cursorHandlers = useGridCursor({
    gridRef,
    date,
    areas: [AREA],
    visibleDates: visible,
    staysOn: (target) => monthOf(target) === monthOf(date),
    getTarget,
    onDateChange,
  })
  const { cursor } = cursorHandlers

  const locate = ({ x, y }: ScreenPoint): GridPoint | null => {
    const cells = [...(gridRef.current?.querySelectorAll<HTMLElement>('[data-cell]') ?? [])].map((cell) => {
      const { left, right, top, bottom } = cell.getBoundingClientRect()
      const distance = Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom))
      return { distance, date: cell.dataset.cell?.split(':')[1] }
    })
    const nearest = cells.reduce<(typeof cells)[number] | null>(
      (best, cell) => (best && best.distance <= cell.distance ? best : cell),
      null,
    )
    return nearest?.date === undefined ? null : { area: 'date', date: nearest.date }
  }
  const dragHandlers = useDrag({
    gridRef,
    view,
    entries,
    interaction,
    visibleDates: visible,
    hiddenWeekdays,
    scale: null,
    defaultMinutes: DEFAULT_MINUTES,
    locate,
    getScrollArea: pageScrollArea,
    onDateChange,
  })

  const openWeek = openDay && weeks.find(({ dates }) => dates.includes(openDay.date))
  const openColumn = openWeek ? openWeek.dates.indexOf(openDay.date) : -1
  const columns = weeks[0]?.dates.length ?? 7

  return (
    <S.Root>
      <S.Hint id={hintId}>
        Use the arrow keys to move between days, and Enter to go to the events of a day. Press N on a day to create an
        event, and M on an event to move it.
      </S.Hint>
      <S.Grid
        ref={gridRef}
        role="grid"
        aria-label={title}
        aria-describedby={hintId}
        onKeyDown={(event) => {
          if (!dragHandlers.handleKeyDown(event)) cursorHandlers.handleKeyDown(event)
        }}
        onPointerDown={(event) => {
          cursorHandlers.handlePointerDown(event)
          dragHandlers.handlePointerDown(event)
        }}
      >
        <S.HeaderRow role="row" $columns={columns}>
          {weeks[0]?.dates.map((first) => {
            const name = selectWeekdayNames(names, weekStartsOn)[
              datesBetween(range.startDate, first).length % 7
            ]
            return (
              <S.Weekday key={first} role="columnheader" aria-label={name?.long}>
                {name?.short}
              </S.Weekday>
            )
          })}
        </S.HeaderRow>
        {weeks.map(({ dates, segments, lanes }) => (
          <S.Week key={dates[0]} role="row" $columns={columns}>
            {dates.map((day, column) => {
              const count = segments.filter(
                ({ startColumn, endColumn }) => startColumn <= column && endColumn > column,
              ).length
              const isOutside = monthOf(day) !== monthOf(date)
              return (
                <S.Day
                  key={day}
                  role="gridcell"
                  tabIndex={day === cursor.date ? 0 : -1}
                  data-cell={cellKey({ area: AREA, date: day })}
                  aria-label={`${names.formatFull(day)}, ${count === 1 ? '1 event' : `${count} events`}`}
                  aria-current={day === today ? 'date' : undefined}
                  $isOutside={isOutside}
                >
                  <S.DayNumber aria-hidden="true" $isToday={day === today} $isOutside={isOutside}>
                    {Number(day.slice(8))}
                  </S.DayNumber>
                  <DayLanes
                    lanes={lanes}
                    dates={dates}
                    column={column}
                    maxLanes={S.MAX_LANES}
                    area={AREA}
                    view={view}
                    openDate={openDay?.date ?? null}
                    showsTimed
                    isEditable={interaction.isEditable}
                    onShowMore={toggleDay}
                    renderEvent={renderEvent}
                  />
                </S.Day>
              )
            })}
          </S.Week>
        ))}
      </S.Grid>
      {openDay && openWeek && (openWeek.lanes.hiddenCounts[openColumn] ?? 0) > 0 && (
        <DayPopover
          date={openDay.date}
          anchor={openDay.anchor}
          entries={openWeek.segments
            .filter(({ startColumn, endColumn }) => startColumn <= openColumn && endColumn > openColumn)
            .map(({ item }) => item.entry)}
          view={view}
          onClose={closeDay}
          renderEvent={renderEvent}
        />
      )}
    </S.Root>
  )
}
