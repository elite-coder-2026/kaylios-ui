import { describeConflict } from '../../core/describeConflict'
import { useSettings } from '../../state/settings'
import * as S from './ConflictList.styles'
import type { ConflictListProps } from './ConflictList.types'

const MAX_SHOWN = 5

/** The events that need the same person or resource at the same time. */
export const ConflictList = ({ conflicts, resources }: ConflictListProps) => {
  const { eventFormats } = useSettings()
  if (conflicts.length === 0) return null
  return (
    <S.Root aria-label="Conflicts">
      <S.Title>⚠ Conflicts with</S.Title>
      <S.List>
        {conflicts.slice(0, MAX_SHOWN).map((conflict) => (
          <li key={conflict.booking.key}>{describeConflict(conflict, resources, eventFormats)}</li>
        ))}
        {conflicts.length > MAX_SHOWN && <li>and {conflicts.length - MAX_SHOWN} more</li>}
      </S.List>
    </S.Root>
  )
}
