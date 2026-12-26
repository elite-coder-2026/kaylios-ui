import type { CalendarDate } from '../../EventCalendar.types'
import type { DragPreview } from '../../state/dragStore'
import { usePreview } from '../../state/dragStore'
import * as S from './DragPreview.styles'
import type { LanePreviewProps } from './DragPreview.types'
import { PreviewCard } from './PreviewCard'

const covers = ({ dates }: DragPreview, date: CalendarDate): boolean => dates.start <= date && dates.end > date

/** The dragged event as a bar, drawn by the first cell it covers in a row. */
export const LanePreview = ({ dates, column, showsTimed, resourceId }: LanePreviewProps) => {
  const preview = usePreview(
    (current) =>
      current.resourceId === resourceId &&
      (showsTimed || current.span.kind === 'allDay') && dates.findIndex((date) => covers(current, date)) === column,
  )
  if (!preview) return null
  return (
    <S.Lane $columns={dates.filter((date) => covers(preview, date)).length}>
      <PreviewCard preview={preview} />
    </S.Lane>
  )
}
