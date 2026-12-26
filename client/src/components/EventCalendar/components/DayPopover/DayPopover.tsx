import { addDays } from '../../../date-range-picker/calendarModel'
import { useSettings } from '../../state/settings'
import { EventCard } from '../EventCard/EventCard'
import { Popover } from '../Popover/Popover'
import * as S from './DayPopover.styles'
import type { DayPopoverProps } from './DayPopover.types'

/** Everything on one day, for days with more events than fit. */
export const DayPopover = <TMeta,>({
  date,
  resourceName,
  entries,
  anchor,
  view,
  onClose,
  renderEvent,
}: DayPopoverProps<TMeta>) => {
  const { dates } = useSettings()
  const title = [dates.formatFull(date), ...(resourceName === undefined ? [] : [resourceName])].join(', ')
  return (
    <Popover anchor={anchor} label={`Events on ${title}`} onClose={onClose}>
      <S.Title>{title}</S.Title>
      <S.List>
        {entries.map(({ occurrence, dates: span, hasConflict, isPending }) => (
          <S.Item key={occurrence.key}>
            <EventCard
              occurrence={occurrence}
              hasConflict={hasConflict}
              isPending={isPending}
              view={view}
              layout="bar"
              continuesBefore={span.start < date}
              continuesAfter={span.end > addDays(date, 1)}
              tabIndex={0}
              isEditable={false}
              renderEvent={renderEvent}
            />
          </S.Item>
        ))}
      </S.List>
    </Popover>
  )
}
