import styled, { css } from 'styled-components'
import { card, focusRing } from '../../theme/helpers'

interface CardProps {
  $color: string | undefined
  $isAllDay: boolean
  $isBlock: boolean
  $hasConflict: boolean
  $continuesBefore: boolean
  $continuesAfter: boolean
  $isFaded: boolean
}

export const Card = styled.button<CardProps>`
  ${card}
  position: relative;
  display: flex;
  flex-direction: ${({ $isBlock }) => ($isBlock ? 'column' : 'row')};
  gap: ${({ theme, $isBlock }) => ($isBlock ? 0 : theme.eventCalendar.space.xs)};
  align-items: ${({ $isBlock }) => ($isBlock ? 'stretch' : 'center')};
  width: 100%;
  height: 100%;
  padding: ${({ theme }) => `${theme.eventCalendar.space.xxs} ${theme.eventCalendar.space.xs}`};
  overflow: hidden;
  border-style: ${({ $hasConflict }) => ($hasConflict ? 'dashed' : 'solid')};
  border-color: ${({ theme, $hasConflict }) =>
    $hasConflict ? theme.eventCalendar.colors.warning : theme.eventCalendar.colors.border};
  border-inline-start: ${({ theme, $color, $continuesBefore }) =>
    `${$continuesBefore ? '1px' : '4px'} solid ${$color ?? theme.eventCalendar.colors.accent}`};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.sm};
  border-start-start-radius: ${({ $continuesBefore }) => $continuesBefore && 0};
  border-end-start-radius: ${({ $continuesBefore, $isBlock }) => $continuesBefore && !$isBlock && 0};
  border-start-end-radius: ${({ $continuesBefore, $continuesAfter, $isBlock }) =>
    ($isBlock ? $continuesBefore : $continuesAfter) && 0};
  border-end-end-radius: ${({ $continuesAfter }) => $continuesAfter && 0};
  background: ${({ theme, $isAllDay }) =>
    $isAllDay ? theme.eventCalendar.colors.accentSoft : theme.eventCalendar.colors.surface};
  box-shadow: ${({ theme }) => theme.eventCalendar.shadow.raised};
  font: inherit;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
  line-height: 1.3;
  text-align: start;
  cursor: pointer;
  opacity: ${({ $isFaded }) => ($isFaded ? 0.6 : 1)};
  -webkit-touch-callout: none;

  &:hover {
    background: ${({ theme }) => theme.eventCalendar.colors.surfaceHover};
  }

  &:focus-visible {
    ${focusRing}
    z-index: ${({ theme }) => theme.eventCalendar.zIndex.event};
    outline-offset: 0;
  }
`

export const Title = styled.span<{ $isBlock: boolean }>`
  /* In a short block the title keeps its line, and the time below it is cut off instead. */
  flex: ${({ $isBlock }) => ($isBlock ? 'none' : '0 1 auto')};
  min-width: 0;
  max-height: 100%;
  overflow: hidden;
  font-weight: 600;
  text-overflow: ellipsis;
  white-space: ${({ $isBlock }) => ($isBlock ? 'normal' : 'nowrap')};
  overflow-wrap: anywhere;
`

export const Time = styled.span<{ $isBlock: boolean; $isRow: boolean }>`
  flex: none;
  /* Lines the titles of a list up. */
  min-width: ${({ $isRow }) => $isRow && '9.5rem'};
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  white-space: ${({ $isBlock }) => ($isBlock ? 'normal' : 'nowrap')};
`

export const Location = styled.span`
  /* Gives way before the title does. */
  flex: 0 1000 auto;
  min-width: 0;
  overflow: hidden;
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const Warning = styled.span`
  color: ${({ theme }) => theme.eventCalendar.colors.warning};
`

/** Where a drag resizes the event instead of moving it. */
export const Handle = styled.span<{ $isBlock: boolean; $edge: 'start' | 'end' }>`
  position: absolute;
  ${({ $isBlock, $edge }) =>
    $isBlock
      ? css`
          inset-inline: 0;
          inset-block-${$edge}: 0;
          height: 6px;
          cursor: ns-resize;
        `
      : css`
          inset-block: 0;
          inset-inline-${$edge}: 0;
          width: 8px;
          cursor: ew-resize;
        `}
`
