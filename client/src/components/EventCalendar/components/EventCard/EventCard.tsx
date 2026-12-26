import { memo, use } from 'react'
import { CardActionsContext } from '../../state/interaction'
import { useIsDragged } from '../../state/dragStore'
import { useSettings } from '../../state/settings'
import * as S from './EventCard.styles'
import type { EventCardProps } from './EventCard.types'

const EventCardContent = <TMeta,>({
  occurrence,
  hasConflict,
  isPending,
  view,
  layout,
  continuesBefore,
  continuesAfter,
  tabIndex,
  cells,
  isEditable,
  renderEvent,
}: EventCardProps<TMeta>) => {
  const { eventFormats } = useSettings()
  const { event, source } = occurrence
  const { open } = use(CardActionsContext)
  const isDragged = useIsDragged(occurrence.key)
  const isBlock = layout === 'block'
  const isRow = layout === 'row'
  const name = [
    event.title,
    eventFormats.full(event),
    ...(source.recurrence ? ['repeats'] : []),
    ...(hasConflict ? ['has a conflict'] : []),
    ...(isPending ? ['saving'] : []),
  ].join(', ')

  // Bars stand for whole days, so only events made of whole days can be resized by them.
  const canResize = isEditable && (isBlock || event.kind === 'allDay')

  const time = (): string | null => {
    if (event.kind === 'allDay') return isRow ? 'All day' : null
    const start = Date.parse(event.start)
    if (isRow && (continuesBefore || continuesAfter)) {
      // Only what matters on this day. The accessible name has the whole range.
      if (continuesBefore && continuesAfter) return 'All day'
      return continuesBefore
        ? `Until ${eventFormats.startTime(Date.parse(event.end))}`
        : `From ${eventFormats.startTime(start)}`
    }
    if (isBlock || isRow) return eventFormats.timeRange(start, Date.parse(event.end))
    return continuesBefore ? null : eventFormats.startTime(start)
  }
  const shownTime = time()
  const title = (
    <S.Title $isBlock={isBlock}>
      {hasConflict && <S.Warning>⚠{'\u00a0'}</S.Warning>}
      {event.title}
      {source.recurrence && '\u00a0↻'}
      {isPending && '\u00a0…'}
    </S.Title>
  )

  return (
    <S.Card
      type="button"
      aria-label={name}
      aria-haspopup="dialog"
      title={name}
      tabIndex={tabIndex}
      data-cells={cells}
      data-event={occurrence.key}
      aria-keyshortcuts={isEditable ? 'M' : undefined}
      onClick={(click) => open(occurrence.key, click.currentTarget)}
      $color={event.color}
      $isAllDay={event.kind === 'allDay'}
      $isBlock={isBlock}
      $hasConflict={hasConflict}
      $continuesBefore={continuesBefore}
      $continuesAfter={continuesAfter}
      $isFaded={isDragged || isPending}
    >
      {renderEvent ? (
        renderEvent({ event, occurrence, view, hasConflict, isPending })
      ) : (
        <>
          {isBlock && title}
          {shownTime !== null && (
            <S.Time $isBlock={isBlock} $isRow={isRow}>
              {/* Keeps the parts of a time in order where the page runs the other way. */}
              <bdi>{shownTime}</bdi>
            </S.Time>
          )}
          {!isBlock && title}
          {isRow && event.location !== undefined && <S.Location>{event.location}</S.Location>}
        </>
      )}
      {canResize && !continuesBefore && <S.Handle data-edge="start" $isBlock={isBlock} $edge="start" />}
      {canResize && !continuesAfter && <S.Handle data-edge="end" $isBlock={isBlock} $edge="end" />}
    </S.Card>
  )
}

/** One event on screen. Renders again only when something about that event changes. */
export const EventCard = memo(EventCardContent) as typeof EventCardContent
