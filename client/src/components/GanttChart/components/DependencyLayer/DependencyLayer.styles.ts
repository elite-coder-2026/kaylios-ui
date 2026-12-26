import styled from 'styled-components'
import { token } from '../../theme/helpers'

interface LayerProps {
  $width: number
  $top: number
  $height: number
}

/** The only SVG for links, as large as what is rendered. */
export const Layer = styled.svg.attrs<LayerProps>(({ $width, $top, $height }) => ({
  style: { width: `${$width}px`, top: `${$top}px`, height: `${$height}px` },
}))<LayerProps>`
  position: absolute;
  inset-inline-start: 0;
  z-index: ${token(({ zIndex }) => zIndex.links)};
  overflow: hidden;
  fill: none;
  pointer-events: none;

  /* Paths are drawn from left to right. */
  &:dir(rtl) {
    transform: scaleX(-1);
  }
`

export const Line = styled.path<{ $isOpen: boolean }>`
  stroke: ${({ $isOpen }) => token(({ colors }) => ($isOpen ? colors.accent : colors.link))};
  stroke-width: ${({ $isOpen }) => ($isOpen ? 2.5 : 1.5)};
  stroke-linejoin: round;
`

/** Easier to hit than the line itself. */
export const HitArea = styled.path`
  stroke: transparent;
  stroke-width: 14;
  cursor: pointer;
  pointer-events: stroke;

  &:hover + ${Line} {
    stroke: ${token(({ colors }) => colors.accent)};
    stroke-width: 2.5;
  }
`

export const Draft = styled.path<{ $isRefused: boolean }>`
  stroke: ${({ $isRefused }) => token(({ colors }) => ($isRefused ? colors.danger : colors.accent))};
  stroke-width: 2;
  stroke-dasharray: 5 4;
`
