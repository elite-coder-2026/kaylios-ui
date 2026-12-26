import { useState } from 'react'
import type { LinkDraft } from '../../hooks/useLinkDraw'
import { nameOf } from '../../state/describe'
import type { ProjectData } from '../../engine/schedule.ts'
import { typeBetween } from '../../timeline/linkRouting'
import { ROW_HEIGHT } from '../../timeline/metrics'
import type { RenderWindow } from '../../timeline/viewport'
import { Tooltip } from '../Tooltip/Tooltip'
import * as S from './Timeline.styles'

interface LinkTooltipProps {
  draft: LinkDraft
  data: ProjectData
  window: RenderWindow
}

/** Says beside the pointer which link would be made, or why it cannot be. */
export const LinkTooltip = ({ draft, data, window }: LinkTooltipProps) => {
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null)
  const { from, to, at, refusal } = draft
  return (
    <>
      <S.TooltipAnchor ref={setAnchor} $left={at.x - window.from} $width={0} $top={Math.floor(at.y / ROW_HEIGHT) * ROW_HEIGHT} />
      {anchor && (
        <Tooltip key={`${at.x} ${at.y}`} anchor={anchor}>
          {to ? (
            <>
              <S.TooltipName>
                {nameOf(data, from.id)} → {nameOf(data, to.id)}
              </S.TooltipName>
              <div>
                {from.side === 'end' ? 'Finish' : 'Start'} to {to.side === 'end' ? 'finish' : 'start'} ({typeBetween(from.side, to.side)})
              </div>
            </>
          ) : (
            'Drop on the start or end of another task.'
          )}
          {refusal !== null && <S.Refusal>⚠ {refusal}</S.Refusal>}
        </Tooltip>
      )}
    </>
  )
}
