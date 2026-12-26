import { useCallback, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { DayLanes } from '../../components/DayLanes/DayLanes'
import type { LaneItem } from '../../components/DayLanes/DayLanes.types'
import { DayPopover } from '../../components/DayPopover/DayPopover'
import { layoutDayColumn } from '../../core/dayColumn'
import { segmentsOfDay } from '../../core/daySegments'
import { createTimeScale } from '../../core/dragMath'
import type { GridPoint } from '../../core/dragMath'
import type { CalendarEntry } from '../../core/entries'
import { assignLanes, limitLanes } from '../../core/monthLanes'
import { skipHidden, stepDate } from '../../core/navigation'
import { axisMarks, createAxisDay, createTimeAxis, timeToAxis } from '../../core/timeAxis'
import { addDays } from '../../../date-range-picker/calendarModel'
import type { ScreenPoint, ScrollArea } from '../../hooks/autoScroll'
import { isRightToLeft } from '../../hooks/isRightToLeft'
import { useDrag } from '../../hooks/useDrag'
import { areaOf, parseArea } from '../../hooks/gridArea'
import type { AreaKind } from '../../hooks/gridArea'
import { cellKey, useGridCursor } from '../../hooks/useGridCursor'
import type { CellPosition } from '../../hooks/useGridCursor'
import { useSettings } from '../../state/settings'
import { DayColumn } from './DayColumn'
import type { CalendarDate } from '../../EventCalendar.types'
import * as S from './TimeGrid.styles'
import type { ColumnGridProps, GridColumn } from './TimeGrid.types'

const MAX_ALL_DAY_LANES = 4
/** Where the grid is scrolled to at first when there are no business hours. */
const DEFAULT_START_HOUR = 8
/** Leaves room for the hour label, which is centered on its line. */
const LABEL_MARGIN_PX = 12

const isInColumn = <TMeta,>({ date, resourceId }: GridColumn<TMeta>, other: GridColumn<TMeta> | undefined): boolean =>
  date === other?.date && resourceId === other.resourceId

/** Columns side by side on one time axis. Each is a day, or a resource on the same day. */
export const ColumnGrid = <TMeta,>({
  view,
  date,
  title,
  hint,
  columns,
  entries,
  hiddenWeekdays,
  dayStart,
  dayEnd,
  businessHours,
  interaction,
  onDateChange,
  renderEvent,
  ref,
}: ColumnGridProps<TMeta>) => {
  const { dates: names, formats, eventFormats, timeZone, today } = useSettings()
  const id = useId()
  const gridRef = useRef<HTMLDivElement>(null)
  const scrollerRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const stickyRef = useRef<HTMLDivElement>(null)
  const [openList, setOpenList] = useState<{ column: GridColumn<TMeta>; anchor: HTMLElement } | null>(null)
  const isByResource = columns.some(({ resourceId }) => resourceId !== undefined)
  const dates = useMemo(() => [...new Set(columns.map((column) => column.date))], [columns])
  const resources = useMemo(
    () => columns.flatMap(({ resourceId, heading }) => (resourceId === undefined ? [] : [{ id: resourceId, name: heading }])),
    [columns],
  )
  const area = (kind: AreaKind, column: number): string => areaOf(kind, isByResource ? column : null)

  const { axis, days, marks } = useMemo(() => {
    const newAxis = createTimeAxis({ dates, timeZone, dayStart, dayEnd })
    const newDays = dates.map((day) => createAxisDay(newAxis, day, timeZone))
    return { axis: newAxis, days: newDays, marks: axisMarks(newAxis, newDays, timeZone) }
  }, [dates, timeZone, dayStart, dayEnd])
  const hourPositions = useMemo(() => marks.map(({ position }) => position), [marks])

  const placedColumns = useMemo(
    () =>
      columns.flatMap((column) => {
        const day = days.find((other) => other.date === column.date)
        if (!day) return []
        const segments = segmentsOfDay(column.entries, column.date, timeZone)
        return [{ column, day, layout: layoutDayColumn(segments, axis, day, timeZone) }]
      }),
    [columns, days, axis, timeZone],
  )
  /** All-day events run across days, but each resource has lanes of its own. */
  const laneRows = useMemo(() => {
    const createRow = (rowEntries: readonly CalendarEntry<TMeta>[], rowDates: readonly CalendarDate[]) => {
      const items = rowEntries
        .filter(({ occurrence }) => occurrence.event.kind === 'allDay')
        .map((entry): LaneItem<TMeta> => ({ ...entry.dates, entry }))
      const segments = assignLanes(items, rowDates)
      return { dates: rowDates, segments, lanes: limitLanes(segments, rowDates.length, MAX_ALL_DAY_LANES) }
    }
    return isByResource ? columns.map((column) => createRow(column.entries, [column.date])) : [createRow(entries, dates)]
  }, [isByResource, columns, entries, dates])
  const allDay = columns.flatMap((_, index) => {
    const row = laneRows[isByResource ? index : 0]
    const position = isByResource ? 0 : index
    if (!row) return []
    const on = row.segments.filter(({ startColumn, endColumn }) => startColumn <= position && endColumn > position)
    return [{ row, position, entries: on.map(({ item }) => item.entry), hiddenCount: row.lanes.hiddenCounts[position] ?? 0 }]
  })
  const laneCount = laneRows.reduce(
    (most, { segments }) => segments.reduce((highest, { lane }) => Math.max(highest, lane + 1), most),
    1,
  )
  const usedLanes = Math.min(MAX_ALL_DAY_LANES, laneCount)

  const scrollToTime = useCallback(
    (minutes: number) => {
      const scroller = scrollerRef.current
      const body = bodyRef.current
      // The sticky rows cover as much as the body is pushed down by, so the two cancel out.
      if (!scroller || !body) return
      scroller.scrollTop = (timeToAxis(axis, minutes) / axis.length) * body.offsetHeight - LABEL_MARGIN_PX
    },
    [axis],
  )
  useImperativeHandle(ref, () => ({ scrollToTime }), [scrollToTime])
  const firstMinutes = 60 * Math.min(...(businessHours?.map(({ startHour }) => startHour) ?? []), DEFAULT_START_HOUR)
  const firstScroll = useRef(() => scrollToTime(firstMinutes))
  useLayoutEffect(() => firstScroll.current(), [])

  const getTarget = (event: KeyboardEvent, from: CellPosition): CellPosition | null => {
    const forward = isRightToLeft(event.currentTarget) ? -1 : 1
    const { kind, column } = parseArea(from.area)
    const index = column ?? dates.indexOf(from.date)
    const inKind = (areaKind: AreaKind): CellPosition => ({ ...from, area: area(areaKind, index) })
    const toColumn = (next: number): CellPosition => ({
      area: area(kind === 'allDay' ? 'allDay' : 'time', next),
      date: columns[next]?.date ?? from.date,
    })
    const byColumn = (direction: 1 | -1): CellPosition => {
      if (columns[index + direction]) return toColumn(index + direction)
      // Days go on beyond the edge of the screen, but resources do not.
      return isByResource ? from : { ...from, date: skipHidden(addDays(from.date, direction), direction, hiddenWeekdays) }
    }
    switch (event.key) {
      case 'ArrowRight':
        return byColumn(forward)
      case 'ArrowLeft':
        return byColumn(forward === 1 ? -1 : 1)
      case 'ArrowUp':
        return inKind('allDay')
      case 'ArrowDown':
        return inKind('time')
      case 'Home':
        return toColumn(0)
      case 'End':
        return toColumn(columns.length - 1)
      case 'PageDown':
        return { ...from, date: stepDate(view, from.date, 1, hiddenWeekdays) }
      case 'PageUp':
        return { ...from, date: stepDate(view, from.date, -1, hiddenWeekdays) }
      default:
        return null
    }
  }
  const cursorHandlers = useGridCursor({
    gridRef,
    date,
    areas: columns.flatMap((_, index) => [area('time', index), area('allDay', index)]),
    visibleDates: dates,
    staysOn: (target) => dates.includes(target),
    getTarget,
    onDateChange,
  })
  const { cursor } = cursorHandlers

  const scale = useMemo(
    () => createTimeScale(axis, days, timeZone, interaction.limits.slotMinutes),
    [axis, days, timeZone, interaction.limits.slotMinutes],
  )
  /** The part of the screen where the body shows, between the sticky rows and the bottom edge. */
  const getScrollArea = (): ScrollArea | null => {
    const scroller = scrollerRef.current
    const sticky = stickyRef.current
    if (!scroller || !sticky) return null
    const { left, right, bottom } = scroller.getBoundingClientRect()
    return {
      element: scroller,
      top: sticky.getBoundingClientRect().bottom,
      bottom: Math.min(bottom, window.innerHeight),
      left,
      right,
    }
  }
  const locate = ({ x, y }: ScreenPoint, lockedArea: GridPoint['area'] | null): GridPoint | null => {
    const visible = getScrollArea()
    const boxes = [...(bodyRef.current?.querySelectorAll('[data-cell]') ?? [])].map((cell) => cell.getBoundingClientRect())
    const distances = boxes.map(({ left, right }) => Math.max(left - x, 0, x - right))
    const index = distances.indexOf(Math.min(...distances))
    const box = boxes[index]
    const column = columns[index]
    if (!visible || !box || !column) return null
    const place = { date: column.date, resourceId: column.resourceId }
    if (lockedArea === 'date' || (lockedArea === null && y < visible.top)) return { area: 'date', ...place }
    const inside = Math.max(visible.top, Math.min(y, visible.bottom))
    const position = ((inside - box.top) / box.height) * axis.length
    return { area: 'time', ...place, position: Math.max(0, Math.min(position, axis.length)) }
  }
  const dragHandlers = useDrag({
    gridRef,
    view,
    entries,
    interaction,
    visibleDates: dates,
    resources,
    hiddenWeekdays,
    scale,
    defaultMinutes: firstMinutes,
    locate,
    getScrollArea,
    onDateChange,
  })

  const cellProps = (kind: AreaKind, index: number, column: GridColumn<TMeta>, count: number) => {
    const position = { area: area(kind, index), date: column.date }
    return {
      role: 'gridcell',
      tabIndex: cursor.area === position.area && cursor.date === position.date ? 0 : -1,
      'data-cell': cellKey(position),
      'aria-label': [
        ...(isByResource ? [column.label] : []),
        names.formatFull(column.date),
        ...(kind === 'allDay' ? ['all day'] : []),
        count === 1 ? '1 event' : `${count} events`,
      ].join(', '),
    }
  }
  const openIndex = openList ? columns.findIndex((column) => isInColumn(column, openList.column)) : -1
  const openAllDay = allDay[openIndex]

  return (
    <S.Root>
      <S.Hint id={`${id}-hint`}>{hint}</S.Hint>
      <S.Scroller ref={scrollerRef}>
        <S.Grid
          ref={gridRef}
          role="grid"
          aria-label={title}
          aria-describedby={`${id}-hint`}
          $columns={columns.length}
          onKeyDown={(event) => {
            if (!dragHandlers.handleKeyDown(event)) cursorHandlers.handleKeyDown(event)
          }}
          onPointerDown={(event) => {
            cursorHandlers.handlePointerDown(event)
            dragHandlers.handlePointerDown(event)
          }}
        >
          <S.StickyRows ref={stickyRef} role="rowgroup">
            <S.Row role="row" $columns={columns.length}>
              <S.RowHeader role="columnheader" aria-label="Time" />
              {columns.map(({ date: day, resourceId, label, heading, color }) => (
                <S.ColumnName
                  key={`${day} ${resourceId}`}
                  role="columnheader"
                  aria-label={label}
                  title={label}
                  aria-current={!isByResource && day === today ? 'date' : undefined}
                  $isToday={!isByResource && day === today}
                >
                  {color !== undefined && <S.Swatch aria-hidden="true" $color={color} />}
                  {heading}
                </S.ColumnName>
              ))}
            </S.Row>
            <S.Row role="row" $columns={columns.length}>
              <S.RowHeader role="rowheader">All day</S.RowHeader>
              {columns.map((column, index) => {
                const lanes = allDay[index]
                if (!lanes) return null
                return (
                  <S.AllDayCell
                    key={`${column.date} ${column.resourceId}`}
                    {...cellProps('allDay', index, column, lanes.entries.length)}
                    $lanes={usedLanes}
                  >
                    <DayLanes
                      lanes={lanes.row.lanes}
                      dates={lanes.row.dates}
                      column={lanes.position}
                      resourceId={column.resourceId}
                      maxLanes={MAX_ALL_DAY_LANES}
                      area={area('allDay', index)}
                      view={view}
                      openDate={openIndex === index ? column.date : null}
                      showsTimed={false}
                      isEditable={interaction.isEditable}
                      onShowMore={(_, anchor) => setOpenList(openIndex === index ? null : { column, anchor })}
                      renderEvent={renderEvent}
                    />
                  </S.AllDayCell>
                )
              })}
            </S.Row>
          </S.StickyRows>
          <S.Body ref={bodyRef} role="row" $columns={columns.length} $minutes={axis.length}>
            <S.Gutter role="rowheader" aria-label="Schedule">
              {marks.map(({ position, minutes, instant }) => (
                <S.HourLabel key={position} aria-hidden="true" $top={(position / axis.length) * 100}>
                  <bdi>{instant === null ? formats.hour(minutes) : eventFormats.zonedTime(instant)}</bdi>
                </S.HourLabel>
              ))}
            </S.Gutter>
            {placedColumns.map(({ column, day, layout }, index) => (
              <S.Column
                key={`${column.date} ${column.resourceId}`}
                {...cellProps('time', index, column, layout.placed.length + layout.earlierCount + layout.laterCount)}
                $isShaded={businessHours !== undefined}
              >
                <DayColumn
                  day={day}
                  resourceId={column.resourceId}
                  cells={cellKey({ area: area('time', index), date: column.date })}
                  axis={axis}
                  column={layout}
                  hourPositions={hourPositions}
                  businessHours={businessHours}
                  isToday={day.date === today}
                  view={view}
                  isEditable={interaction.isEditable}
                  renderEvent={renderEvent}
                />
              </S.Column>
            ))}
          </S.Body>
        </S.Grid>
      </S.Scroller>
      {openList && openAllDay && openAllDay.hiddenCount > 0 && (
        <DayPopover
          date={openList.column.date}
          resourceName={isByResource ? openList.column.heading : undefined}
          anchor={openList.anchor}
          entries={openAllDay.entries}
          view={view}
          onClose={() => setOpenList(null)}
          renderEvent={renderEvent}
        />
      )}
    </S.Root>
  )
}
