import styled from 'styled-components'
import { token } from '../../theme/helpers'
import { barBase, conflictMark, sideLabel } from '../../timeline/barParts'
import type { BarStyleProps } from '../../timeline/barParts'
import { BAR_HEIGHT } from '../../timeline/metrics'

/** As wide as it is high, with its centre at the date. */
export const Root = styled.div.attrs<BarStyleProps>(({ $left }) => ({
  style: { insetInlineStart: `${$left - BAR_HEIGHT / 2}px` },
}))<BarStyleProps>`
  ${barBase}
  width: ${BAR_HEIGHT}px;
`

/** Filled when complete. A critical one has a second outline. */
export const Diamond = styled.div<{ $isCritical: boolean; $isComplete: boolean; $isSelected: boolean }>`
  position: absolute;
  inset: 3px;
  border: 2px solid ${token(({ colors }) => colors.milestone)};
  background: ${({ $isComplete }) => token(({ colors }) => ($isComplete ? colors.milestone : colors.surface))};
  outline: ${({ $isCritical, $isSelected }) =>
    token(({ colors }) => ($isSelected ? `3px solid ${colors.accent}` : $isCritical ? `2px solid ${colors.criticalBorder}` : 'none'))};
  outline-offset: ${({ $isCritical }) => ($isCritical ? '1px' : '0')};
  transform: rotate(45deg);
`

export const Label = styled.div`
  ${sideLabel}
`

export const Conflict = styled.span`
  ${conflictMark}
`
