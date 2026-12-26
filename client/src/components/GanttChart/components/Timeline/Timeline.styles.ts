import styled from 'styled-components'
import { token } from '../../theme/helpers'
import { placedStyle } from '../../timeline/barParts'
import type { BarStyleProps } from '../../timeline/barParts'
import { BAR_HEIGHT, BAR_TOP, ROW_HEIGHT, SCROLLBAR_HEIGHT } from '../../timeline/metrics'

/** Clips its content without becoming a scroll container, so that sticky parts still follow the chart. */
export const Root = styled.div`
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow: clip;
`

export const Body = styled.div.attrs<{ $height: number }>(({ $height }) => ({ style: { height: `${$height}px` } }))<{ $height: number }>`
  position: relative;
  flex: 1 0 auto;
  user-select: none;
`

/** Holds what moves with the dates. Scrolling moves only this element. */
export const Track = styled.div.attrs<{ $left: number }>(({ $left }) => ({ style: { insetInlineStart: `${$left}px` } }))<{
  $left: number
}>`
  position: absolute;
  inset-block: 0;
  width: 0;
`

export const Shade = styled.div.attrs<BarStyleProps>(placedStyle)<BarStyleProps>`
  position: absolute;
  inset-block: 0;
  background: ${token(({ colors }) => colors.nonWorking)};
`

const atRow = ({ $top }: { $top: number }) => ({ style: { top: `${$top}px` } })

export const Stripe = styled.div.attrs<{ $top: number }>(atRow)<{ $top: number; $isSelected: boolean }>`
  position: absolute;
  inset-inline: 0;
  height: ${ROW_HEIGHT}px;
  border-block-end: 1px solid ${token(({ colors }) => colors.border)};
  background: ${({ $isSelected }) => ($isSelected ? token(({ colors }) => colors.accentSoft) : 'transparent')};
`

export const BarRow = styled.div.attrs<{ $top: number }>(atRow)<{ $top: number }>`
  position: absolute;
  height: ${ROW_HEIGHT}px;
`

export const Baseline = styled.div.attrs<BarStyleProps>(placedStyle)<BarStyleProps>`
  position: absolute;
  top: ${BAR_TOP + BAR_HEIGHT + 3}px;
  height: 4px;
  border-radius: ${token(({ radius }) => radius.full)};
  background: ${token(({ colors }) => colors.baseline)};
`

export const Today = styled.div.attrs<{ $left: number }>(({ $left }) => ({ style: { insetInlineStart: `${$left}px` } }))<{
  $left: number
}>`
  position: absolute;
  inset-block: 0;
  z-index: ${token(({ zIndex }) => zIndex.today)};
  border-inline-start: 2px solid ${token(({ colors }) => colors.today)};
  pointer-events: none;
`

export const TooltipAnchor = styled.div.attrs<BarStyleProps & { $top: number }>(({ $left, $width, $top }) => ({
  style: { insetInlineStart: `${$left}px`, width: `${$width}px`, top: `${$top}px` },
}))<BarStyleProps & { $top: number }>`
  position: absolute;
  height: ${ROW_HEIGHT}px;
  pointer-events: none;
`

/** One pixel where a link was clicked. */
export const LinkAnchor = styled.div.attrs<{ $left: number; $top: number }>(({ $left, $top }) => ({
  style: { insetInlineStart: `${$left}px`, top: `${$top}px` },
}))<{ $left: number; $top: number }>`
  position: absolute;
  width: 1px;
  height: 1px;
  pointer-events: none;
`

export const EdgeMarker = styled.button.attrs<{ $top: number }>(atRow)<{ $top: number; $side: 'before' | 'after' }>`
  position: absolute;
  ${({ $side }) => ($side === 'before' ? 'inset-inline-start' : 'inset-inline-end')}: ${token(({ space }) => space.xs)};
  z-index: ${token(({ zIndex }) => zIndex.today)};
  width: 24px;
  height: 24px;
  margin-block: ${(ROW_HEIGHT - 24) / 2}px;
  padding: 0;
  border: 1px solid ${token(({ colors }) => colors.borderStrong)};
  border-radius: ${token(({ radius }) => radius.full)};
  background: ${token(({ colors }) => colors.surface)};
  color: ${token(({ colors }) => colors.text)};
  font: inherit;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: ${token(({ colors }) => colors.surfaceHover)};
  }

  /* Browsers mirror these characters in right-to-left text. */
  &::before {
    content: '${({ $side }) => ($side === 'before' ? '‹' : '›')}';
  }
`

export const Scrollbar = styled.div`
  position: sticky;
  bottom: 0;
  z-index: ${token(({ zIndex }) => zIndex.sticky)};
  flex: none;
  height: ${SCROLLBAR_HEIGHT}px;
  overflow: auto hidden;
  background: ${token(({ colors }) => colors.surfaceMuted)};
`

export const ScrollbarContent = styled.div.attrs<{ $width: number }>(({ $width }) => ({ style: { width: `${$width}px` } }))<{
  $width: number
}>`
  height: 1px;
`

export const Refusal = styled.div`
  color: ${token(({ colors }) => colors.danger)};
`

export const TooltipName = styled.div`
  font-weight: 600;
`
