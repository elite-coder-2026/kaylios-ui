import { useMemo, useRef } from 'react'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import * as S from './Tooltip.styles'
import type { TooltipProps } from './Tooltip.types'

/** Details beside an element. The owner decides when it is open. The pointer may move onto it. */
export const Tooltip = ({ anchor, children }: TooltipProps) => {
  const cardRef = useRef<HTMLDivElement>(null)
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor])
  useAnchoredPosition({ open: true, anchorRef, floatingRef: cardRef })
  return (
    <S.Card ref={cardRef} role="tooltip">
      {children}
    </S.Card>
  )
}
