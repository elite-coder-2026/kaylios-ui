import styled from 'styled-components'
import { token } from '../../theme/helpers'
import { barBase, conflictMark, criticalStripes, placedStyle, sideLabel } from '../../timeline/barParts'
import type { BarStyleProps } from '../../timeline/barParts'

export const Bar = styled.div.attrs<BarStyleProps>(placedStyle)<BarStyleProps>`
  ${barBase}
`

export const Track = styled.div<{ $isCritical: boolean; $isSelected: boolean }>`
  position: absolute;
  inset: 0;
  overflow: hidden;
  border: ${({ $isCritical }) => ($isCritical ? '2px' : '1px')} solid
    ${({ $isCritical }) => token(({ colors }) => ($isCritical ? colors.criticalBorder : colors.barBorder))};
  border-radius: ${token(({ radius }) => radius.sm)};
  background-color: ${({ $isCritical }) => token(({ colors }) => ($isCritical ? colors.criticalBar : colors.bar))};
  ${({ $isCritical }) => $isCritical && criticalStripes}
  box-shadow: ${({ $isSelected }) => ($isSelected ? token(({ colors }) => `0 0 0 2px ${colors.accent}`) : 'none')};
`

export const Progress = styled.div.attrs<{ $width: number }>(({ $width }) => ({ style: { width: `${$width}px` } }))<{
  $width: number
  $isCritical: boolean
}>`
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  background: ${({ $isCritical }) => token(({ colors }) => ($isCritical ? colors.criticalProgress : colors.barProgress))};
`

/** Pointer targets. Everything they do is possible with the keyboard or in the task list too. */
export const EndGrip = styled.div`
  position: absolute;
  inset-block: 0;
  inset-inline-end: -6px;
  z-index: 1;
  width: 10px;
  cursor: ew-resize;
`

export const ProgressGrip = styled.div.attrs<{ $left: number }>(({ $left }) => ({ style: { insetInlineStart: `${$left - 6}px` } }))<{
  $left: number
}>`
  position: absolute;
  inset-block-end: -4px;
  z-index: 2;
  width: 12px;
  height: 12px;
  border: 2px solid ${token(({ colors }) => colors.barBorder)};
  border-radius: ${token(({ radius }) => radius.full)};
  background: ${token(({ colors }) => colors.surface)};
  cursor: ew-resize;
  opacity: 0;

  ${Bar}:hover &,
  ${Bar}:focus-visible & {
    opacity: 1;
  }
`

export const InnerLabel = styled.div`
  position: absolute;
  inset: 0;
  padding-inline: ${token(({ space }) => space.sm)};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const SideLabel = styled.div`
  ${sideLabel}
`

export const Conflict = styled.span`
  ${conflictMark}
`
