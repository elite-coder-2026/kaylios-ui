import styled, { css } from 'styled-components'
import { fieldError, floatingCard, focusRing, primaryButton, button, token, visuallyHidden } from '../../theme/helpers'
import { HEADER_HEIGHT, ROW_HEIGHT, SCROLLBAR_HEIGHT } from '../../timeline/metrics'

/** Clips its content without becoming a scroll container, so that sticky parts still follow the chart. */
export const Root = styled.div`
  position: relative;
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
  overflow: clip;
`

export const HeaderRow = styled.div.attrs<{ $offset: number; $width: number }>(({ $offset, $width }) => ({
  style: { transform: `translateX(${$offset}px)`, minWidth: `${$width}px` },
}))<{ $offset: number; $width: number }>`
  position: sticky;
  top: 0;
  z-index: ${token(({ zIndex }) => zIndex.sticky)};
  display: flex;
  flex: none;
  height: ${HEADER_HEIGHT}px;
  border-block-end: 1px solid ${token(({ colors }) => colors.border)};
  background: ${token(({ colors }) => colors.surfaceMuted)};
`

const cell = css`
  position: relative;
  display: flex;
  flex: none;
  gap: ${token(({ space }) => space.xs)};
  align-items: center;
  min-width: 0;
  padding-inline: ${token(({ space }) => space.sm)};
  border-inline-end: 1px solid ${token(({ colors }) => colors.border)};

  &:focus {
    outline: none;
  }

  &:focus-visible {
    ${focusRing}
    z-index: 1;
    outline-offset: -2px;
  }
`

const sized = ({ $width }: { $width: number }) => ({ style: { width: `${$width}px` } })

export const HeaderCell = styled.div.attrs<{ $width: number }>(sized)<{ $width: number }>`
  ${cell}
  align-items: end;
  padding-block-end: ${token(({ space }) => space.sm)};
  font-weight: 600;
  font-size: ${token(({ fontSize }) => fontSize.sm)};
`

export const Resizer = styled.span`
  position: absolute;
  inset-block: 0;
  inset-inline-end: -4px;
  z-index: 1;
  width: 8px;
  cursor: col-resize;
  touch-action: none;

  &:hover {
    background: ${token(({ colors }) => colors.accent)};
  }
`

export const Body = styled.div.attrs<{ $height: number; $offset: number; $width: number }>(({ $height, $offset, $width }) => ({
  style: { height: `${$height}px`, transform: `translateX(${$offset}px)`, minWidth: `${$width}px` },
}))<{ $height: number; $offset: number; $width: number }>`
  position: relative;
  flex: 1 0 auto;
`

export const Row = styled.div.attrs<{ $top: number }>(({ $top }) => ({ style: { top: `${$top}px` } }))<{
  $top: number
  $isSelected: boolean
  $isSummary: boolean
}>`
  position: absolute;
  inset-inline: 0;
  display: flex;
  height: ${ROW_HEIGHT}px;
  border-block-end: 1px solid ${token(({ colors }) => colors.border)};
  background: ${({ $isSelected }) => token(({ colors }) => ($isSelected ? colors.accentSoft : colors.surface))};
  font-weight: ${({ $isSummary }) => ($isSummary ? 600 : 400)};
  font-size: ${token(({ fontSize }) => fontSize.sm)};

  &:hover {
    background: ${({ $isSelected }) => token(({ colors }) => ($isSelected ? colors.accentSoft : colors.surfaceHover))};
  }
`

export const NumberCell = styled.div.attrs<{ $width: number }>(sized)<{ $width: number; $canDrag: boolean }>`
  ${cell}
  justify-content: end;
  color: ${token(({ colors }) => colors.textMuted)};
  font-weight: 400;
  cursor: ${({ $canDrag }) => ($canDrag ? 'grab' : 'default')};
  touch-action: ${({ $canDrag }) => ($canDrag ? 'pan-y' : 'auto')};
  user-select: none;
`

export const Cell = styled.div.attrs<{ $width: number }>(sized)<{ $width: number }>`
  ${cell}
`

export const Indent = styled.span.attrs<{ $level: number }>(({ $level }) => ({ style: { width: `${($level - 1) * 18}px` } }))<{
  $level: number
}>`
  flex: none;
`

export const Toggle = styled.span<{ $isOpen: boolean; $isHidden: boolean }>`
  display: grid;
  flex: none;
  place-items: center;
  width: 1.25rem;
  height: 1.25rem;
  visibility: ${({ $isHidden }) => ($isHidden ? 'hidden' : 'visible')};
  cursor: pointer;

  &::before {
    content: '▸';
    transform: rotate(${({ $isOpen }) => ($isOpen ? '90deg' : '0deg')});
    transition: transform ${token(({ duration }) => duration.fast)};
  }

  [dir='rtl'] &::before {
    transform: rotate(${({ $isOpen }) => ($isOpen ? '90deg' : '180deg')});
  }
`

export const Text = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const Conflict = styled.span`
  flex: none;
  color: ${token(({ colors }) => colors.danger)};
`

export const Hidden = styled.span`
  ${visuallyHidden}
`

export const DropLine = styled.div.attrs<{ $top: number; $height: number }>(({ $top, $height }) => ({
  style: { top: `${$top}px`, height: `${$height}px` },
}))<{ $top: number; $height: number }>`
  position: absolute;
  inset-inline: 0;
  z-index: ${token(({ zIndex }) => zIndex.dragging)};
  border: 2px solid ${token(({ colors }) => colors.accent)};
  border-radius: ${token(({ radius }) => radius.sm)};
  pointer-events: none;
`

export const Empty = styled.p`
  margin: 0;
  padding: ${token(({ space }) => space.lg)};
  color: ${token(({ colors }) => colors.textMuted)};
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

export const ScrollbarContent = styled.div.attrs<{ $width: number }>(sized)<{ $width: number }>`
  height: 1px;
`

export const Input = styled.input`
  position: absolute;
  inset: 0;
  z-index: 1;
  width: 100%;
  padding-inline: ${token(({ space }) => space.sm)};
  border: 2px solid ${token(({ colors }) => colors.accent)};
  background: ${token(({ colors }) => colors.surface)};
  color: ${token(({ colors }) => colors.text)};
  font: inherit;

  &:focus {
    outline: none;
  }

  &[aria-invalid='true'] {
    border-color: ${token(({ colors }) => colors.danger)};
  }
`

export const ErrorCard = styled.div`
  ${floatingCard}
  ${fieldError}
  max-width: 22rem;
  padding: ${token(({ space }) => `${space.xs} ${space.sm}`)};
  border-color: ${token(({ colors }) => colors.danger)};
  border-radius: ${token(({ radius }) => radius.md)};
`

export const Form = styled.form`
  display: grid;
  gap: ${token(({ space }) => space.md)};
`

export const FormButtons = styled.div`
  display: flex;
  gap: ${token(({ space }) => space.sm)};
  justify-content: end;
`

export const Save = styled.button`
  ${primaryButton}
`

export const Cancel = styled.button`
  ${button}
`
