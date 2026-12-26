import { TimePreview } from '../../components/DragPreview/TimePreview'
import { EventCard } from '../../components/EventCard/EventCard'
import { timeToAxis } from '../../core/timeAxis'
import { NowLine } from './NowLine'
import * as S from './TimeGrid.styles'
import type { DayColumnProps } from './TimeGrid.types'

/** What one day shows on the time axis. */
export const DayColumn = <TMeta,>({
  day,
  resourceId,
  cells,
  axis,
  column: { placed, earlierCount, laterCount },
  hourPositions,
  businessHours,
  isToday,
  view,
  isEditable,
  renderEvent,
}: DayColumnProps<TMeta>) => {
  const percent = (position: number): number => (position / axis.length) * 100
  const weekday = new Date(day.date).getUTCDay()
  const open = businessHours?.filter(({ weekdays }) => weekdays.some((value) => value === weekday)) ?? []
  return (
    <>
      {open.map(({ startHour, endHour }) => {
        const start = timeToAxis(axis, startHour * 60)
        const end = timeToAxis(axis, endHour * 60)
        return <S.Business key={`${startHour}-${endHour}`} $top={percent(start)} $height={percent(end - start)} />
      })}
      {day.missing.map(({ start, end }) => (
        <S.Missing key={start} data-testid="missing-time" $top={percent(start)} $height={percent(end - start)} />
      ))}
      {hourPositions.map((position) => (
        <S.HourLine key={position} $top={percent(position)} />
      ))}
      {placed.map(({ item: { segment }, start, end, column, columnSpan, columnCount }) => (
        <S.Slot
          key={segment.entry.occurrence.key}
          $top={percent(start)}
          $height={percent(end - start)}
          $start={(column / columnCount) * 100}
          $width={(columnSpan / columnCount) * 100}
        >
          <EventCard
            occurrence={segment.entry.occurrence}
            hasConflict={segment.entry.hasConflict}
            isPending={segment.entry.isPending}
            view={view}
            layout="block"
            continuesBefore={!segment.isStart}
            continuesAfter={!segment.isEnd}
            tabIndex={-1}
            isEditable={isEditable(segment.entry.occurrence)}
            cells={cells}
            renderEvent={renderEvent}
          />
        </S.Slot>
      ))}
      {earlierCount > 0 && <S.OutsideNote $side="top">{earlierCount} earlier</S.OutsideNote>}
      {laterCount > 0 && <S.OutsideNote $side="bottom">{laterCount} later</S.OutsideNote>}
      <TimePreview day={day} resourceId={resourceId} axis={axis} />
      {isToday && <NowLine axis={axis} day={day} />}
    </>
  )
}
