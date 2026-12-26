import { memo, useLayoutEffect, useRef } from 'react'
import { addDays } from '../../../date-range-picker/calendarModel'
import { EventCard } from '../../components/EventCard/EventCard'
import { useSettings } from '../../state/settings'
import * as S from './Agenda.styles'
import type { AgendaItemProps } from './Agenda.types'

const AgendaItemContent = <TMeta,>({
  row,
  index,
  setSize,
  top,
  isActive,
  observe,
  renderEvent,
}: AgendaItemProps<TMeta>) => {
  const { dates, today } = useSettings()
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => (ref.current ? observe(ref.current) : undefined), [observe])
  const isToday = row.date === today
  return (
    <S.Row
      ref={ref}
      role="listitem"
      aria-posinset={index + 1}
      aria-setsize={setSize}
      data-index={index}
      data-row={row.id}
      $top={top}
    >
      {row.type === 'day' ? (
        <S.Day $isToday={isToday}>
          {dates.formatFull(row.date)}
          {isToday && ' (today)'}
        </S.Day>
      ) : (
        <EventCard
          occurrence={row.entry.occurrence}
          hasConflict={row.entry.hasConflict}
          isPending={row.entry.isPending}
          view="agenda"
          layout="row"
          continuesBefore={row.entry.dates.start < row.date}
          continuesAfter={row.entry.dates.end > addDays(row.date, 1)}
          tabIndex={isActive ? 0 : -1}
          isEditable={false}
          renderEvent={renderEvent}
        />
      )}
    </S.Row>
  )
}

export const AgendaItem = memo(AgendaItemContent) as typeof AgendaItemContent
