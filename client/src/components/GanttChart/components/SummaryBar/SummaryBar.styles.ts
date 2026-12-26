import styled from 'styled-components'
import { token } from '../../theme/helpers'
import { barBase, placedStyle, sideLabel } from '../../timeline/barParts'
import type { BarStyleProps } from '../../timeline/barParts'

const THICKNESS = 8

export const Bar = styled.div.attrs<BarStyleProps>(placedStyle)<BarStyleProps>`
  ${barBase}
`

/** A line with a leg at both ends, like a bracket around the tasks below. */
export const Bracket = styled.div<{ $isCritical: boolean; $isSelected: boolean }>`
  position: absolute;
  inset-block-start: 3px;
  inset-inline: 0;
  height: ${THICKNESS}px;
  border: 1px solid ${({ $isCritical }) => token(({ colors }) => ($isCritical ? colors.criticalBorder : colors.summary))};
  border-block-start-width: ${({ $isCritical }) => ($isCritical ? '3px' : '1px')};
  background: ${token(({ colors }) => colors.surface)};
  box-shadow: ${({ $isSelected }) => ($isSelected ? token(({ colors }) => `0 0 0 2px ${colors.accent}`) : 'none')};

  &::before,
  &::after {
    position: absolute;
    top: 100%;
    width: 3px;
    height: 6px;
    background: ${({ $isCritical }) => token(({ colors }) => ($isCritical ? colors.criticalBorder : colors.summary))};
    content: '';
  }

  &::before {
    inset-inline-start: -1px;
  }

  &::after {
    inset-inline-end: -1px;
  }
`

export const Progress = styled.div.attrs<{ $width: number }>(({ $width }) => ({ style: { width: `${$width}px` } }))<{
  $width: number
}>`
  max-width: 100%;
  height: 100%;
  background: ${token(({ colors }) => colors.summary)};
`

export const Label = styled.div`
  ${sideLabel}
  font-weight: 600;
`
