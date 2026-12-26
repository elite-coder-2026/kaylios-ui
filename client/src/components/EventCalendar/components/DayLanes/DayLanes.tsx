import { cellKey } from '../../hooks/useGridCursor'
import { useSettings } from '../../state/settings'
import { LanePreview } from '../DragPreview/LanePreview'
import { EventCard } from '../EventCard/EventCard'
import * as S from './DayLanes.styles'
import type { DayLanesProps } from './DayLanes.types'

/** The all-day and multi-day events that begin in one cell of a row, and its "+N more" button. */
export const DayLanes = <TMeta,>({
  lanes,
  dates,
  column,
  resourceId,
  maxLanes,
  area,
  view,
  openDate,
  showsTimed,
  isEditable,
  onShowMore,
  renderEvent,
}: DayLanesProps<TMeta>) => {
  const settings = useSettings()
  const date = dates[column]
  const hiddenCount = lanes.hiddenCounts[column] ?? 0
  return (
    <S.Root>
      {lanes.visible
        .filter(({ startColumn }) => startColumn === column)
        .map(({ item: { entry }, lane, startColumn, endColumn, continuesBefore, continuesAfter }) => (
          <S.Lane key={entry.occurrence.key} $lane={lane} $columns={endColumn - startColumn}>
            <EventCard
              occurrence={entry.occurrence}
              hasConflict={entry.hasConflict}
              isPending={entry.isPending}
              view={view}
              layout="bar"
              continuesBefore={continuesBefore}
              continuesAfter={continuesAfter}
              tabIndex={-1}
              isEditable={isEditable(entry.occurrence)}
              cells={dates
                .slice(startColumn, endColumn)
                .map((covered) => cellKey({ area, date: covered }))
                .join(' ')}
              renderEvent={renderEvent}
            />
          </S.Lane>
        ))}
      {hiddenCount > 0 && date !== undefined && (
        <S.Lane $lane={maxLanes - 1} $columns={1}>
          <S.MoreButton
            type="button"
            tabIndex={-1}
            data-cells={cellKey({ area, date })}
            aria-haspopup="dialog"
            aria-expanded={openDate === date}
            aria-label={`${hiddenCount} more on ${settings.dates.formatFull(date)}`}
            onClick={(event) => onShowMore(date, event.currentTarget)}
          >
            +{hiddenCount} more
          </S.MoreButton>
        </S.Lane>
      )}
      <LanePreview dates={dates} column={column} showsTimed={showsTimed} resourceId={resourceId} />
    </S.Root>
  )
}
