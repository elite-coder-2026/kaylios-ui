import { describeRecurrence } from '../../core/describeRecurrence'
import { createEventFormats } from '../../core/formats'
import { useSettings } from '../../state/settings'
import { ConflictList } from '../ConflictList/ConflictList'
import { Popover } from '../Popover/Popover'
import * as S from './EventPopover.styles'
import type { EventPopoverProps } from './EventPopover.types'

/** The details of one event, beside its card. */
export const EventPopover = <TMeta,>({
  occurrence,
  anchor,
  resources,
  conflicts,
  onEdit,
  onDelete,
  onClose,
  renderEventDetails,
}: EventPopoverProps<TMeta>) => {
  const { locale, timeZone, formats, eventFormats } = useSettings()
  const { event, source } = occurrence
  const ownZone = event.kind === 'timed' && event.timeZone !== timeZone ? event.timeZone : null
  const facts: [string, string | undefined][] = [
    ['When', eventFormats.full(event)],
    [`In ${ownZone?.replaceAll('_', ' ')}`, ownZone ? createEventFormats(locale, ownZone).full(event) : undefined],
    ['Repeats', source.recurrence && describeRecurrence(source.recurrence, formats)],
    ['Location', event.location],
    ['Resources', event.resourceIds?.map((id) => resources.find((resource) => resource.id === id)?.name ?? id).join(', ')],
    ['Attendees', event.attendees?.map(({ name, status }) => `${name} (${status})`).join('\n')],
    ['Description', event.description],
  ]
  return (
    <Popover anchor={anchor} label={event.title} onClose={onClose}>
      <S.Root>
        <S.Title $color={event.color}>{event.title}</S.Title>
        {renderEventDetails ? (
          renderEventDetails({ event, occurrence, onClose })
        ) : (
          <S.Facts>
            {facts.map(
              ([name, value]) =>
                value && (
                  <div key={name}>
                    <dt>{name}</dt>
                    <dd>
                      <bdi>{value}</bdi>
                    </dd>
                  </div>
                ),
            )}
          </S.Facts>
        )}
        <ConflictList conflicts={conflicts} resources={resources} />
        <S.Actions>
          {onEdit && (
            <S.Button type="button" onClick={onEdit}>
              Edit
            </S.Button>
          )}
          {onDelete && (
            <S.DeleteButton type="button" onClick={onDelete}>
              Delete
            </S.DeleteButton>
          )}
          <S.Button
            type="button"
            onClick={() => {
              onClose()
              anchor.focus()
            }}
          >
            Close
          </S.Button>
        </S.Actions>
      </S.Root>
    </Popover>
  )
}
