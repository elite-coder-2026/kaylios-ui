import { MIN_EVENT_MINUTES } from '../../core/dayColumn'
import { instantToAxis } from '../../core/timeAxis'
import { dayBounds } from '../../core/zonedTime'
import { usePreview } from '../../state/dragStore'
import { useSettings } from '../../state/settings'
import * as S from './DragPreview.styles'
import type { TimePreviewProps } from './DragPreview.types'
import { PreviewCard } from './PreviewCard'

/** The part of the dragged event that falls on one day of a time axis. */
export const TimePreview = ({ day, resourceId, axis }: TimePreviewProps) => {
  const { timeZone } = useSettings()
  const preview = usePreview(
    ({ span, dates, resourceId: target }) =>
      span.kind === 'timed' && target === resourceId && dates.start <= day.date && dates.end > day.date,
  )
  if (preview?.span.kind !== 'timed') return null
  const bounds = dayBounds(day.date, timeZone)
  const start = Math.max(bounds.start, Date.parse(preview.span.start))
  const end = Math.min(bounds.end, Date.parse(preview.span.end))
  const clamp = (position: number): number => Math.max(0, Math.min(position, axis.length))
  const top = Math.min(clamp(instantToAxis(axis, day, start, 'start', timeZone)), axis.length - MIN_EVENT_MINUTES)
  const bottom = Math.max(clamp(instantToAxis(axis, day, end, 'end', timeZone)), top + MIN_EVENT_MINUTES)
  return (
    <S.Block $top={(top / axis.length) * 100} $height={((bottom - top) / axis.length) * 100}>
      <PreviewCard preview={preview} />
    </S.Block>
  )
}
