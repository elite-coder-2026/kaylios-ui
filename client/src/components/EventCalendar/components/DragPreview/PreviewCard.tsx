import { useLayoutEffect, useRef } from 'react'
import { useSettings } from '../../state/settings'
import * as S from './DragPreview.styles'
import type { PreviewCardProps } from './DragPreview.types'

/** Shows where an event would go. The live region tells the same to screen readers. */
export const PreviewCard = ({ preview }: PreviewCardProps) => {
  const { eventFormats } = useSettings()
  const { mode, occurrence, span, problem } = preview
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    if (mode === 'keyboard') ref.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [mode, span])
  return (
    <S.Card ref={ref} aria-hidden="true" data-testid="drag-preview" $isAllowed={problem === null}>
      {problem !== null && <strong>{problem} </strong>}
      {span.kind === 'timed' && <><bdi>{eventFormats.timeRange(Date.parse(span.start), Date.parse(span.end))}</bdi> </>}
      <S.Title>{occurrence?.event.title ?? 'New event'}</S.Title>
    </S.Card>
  )
}
