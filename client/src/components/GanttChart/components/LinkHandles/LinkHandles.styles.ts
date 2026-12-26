import styled from 'styled-components'
import { token } from '../../theme/helpers'
import type { BarSide } from '../../timeline/linkRouting'

/** Only takes the pointer while its bar has it, so that the links beside the bar can be clicked. */
export const Handle = styled.div<{ $side: BarSide }>`
  position: absolute;
  inset-block: 0;
  ${({ $side }) => ($side === 'start' ? 'inset-inline-start: -16px' : 'inset-inline-end: -20px')};
  z-index: 1;
  width: 16px;
  cursor: crosshair;
  opacity: 0;
  pointer-events: none;

  &::before {
    position: absolute;
    inset: 5px 3px;
    border: 2px solid ${token(({ colors }) => colors.accent)};
    border-radius: ${token(({ radius }) => radius.full)};
    background: ${token(({ colors }) => colors.surface)};
    content: '';
  }

  &:hover::before {
    background: ${token(({ colors }) => colors.accent)};
  }

  [data-bar]:hover > &,
  [data-drawing='true'] & {
    opacity: 1;
    pointer-events: auto;
  }

  @media (hover: none) {
    [data-bar]:focus > & {
      opacity: 1;
      pointer-events: auto;
    }
  }
`
