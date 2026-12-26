import styled from 'styled-components'
import { token } from '../../theme/helpers'
import { placedStyle } from '../../timeline/barParts'
import type { BarStyleProps } from '../../timeline/barParts'
import { HEADER_HEIGHT } from '../../timeline/metrics'

export const Root = styled.div`
  position: sticky;
  top: 0;
  z-index: ${token(({ zIndex }) => zIndex.sticky)};
  flex: none;
  height: ${HEADER_HEIGHT}px;
  overflow: clip;
  border-block-end: 1px solid ${token(({ colors }) => colors.border)};
  background: ${token(({ colors }) => colors.surfaceMuted)};
  font-size: ${token(({ fontSize }) => fontSize.xs)};
  user-select: none;
`

export const Row = styled.div`
  position: relative;
  height: 50%;
`

export const Track = styled.div.attrs<{ $left: number }>(({ $left }) => ({ style: { insetInlineStart: `${$left}px` } }))<{
  $left: number
}>`
  position: absolute;
  inset-block: 0;
  width: 0;
`

export const Cell = styled.div.attrs<BarStyleProps>(placedStyle)<BarStyleProps & { $isMajor: boolean }>`
  position: absolute;
  inset-block: 0;
  padding-inline: ${token(({ space }) => space.xs)};
  overflow: hidden;
  border-inline-end: 1px solid ${token(({ colors }) => colors.border)};
  border-block-end: ${({ $isMajor }) => ($isMajor ? token(({ colors }) => `1px solid ${colors.border}`) : 'none')};
  color: ${({ $isMajor }) => token(({ colors }) => ($isMajor ? colors.text : colors.textMuted))};
  font-weight: ${({ $isMajor }) => ($isMajor ? 600 : 400)};
  line-height: ${HEADER_HEIGHT / 2}px;
  text-align: ${({ $isMajor }) => ($isMajor ? 'start' : 'center')};
  white-space: nowrap;
`
