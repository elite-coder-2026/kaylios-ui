import styled from 'styled-components'
import { card, focusRing, visuallyHidden } from '../../theme/helpers'

export const VIEWPORT_PX = 672

export const Root = styled.div`
  ${card}
  padding: 0;
  overflow: hidden;
`

export const Hint = styled.p`
  ${visuallyHidden}
`

export const Viewport = styled.div`
  position: relative;
  max-height: ${VIEWPORT_PX}px;
  overflow: hidden auto;
  overscroll-behavior: contain;
  /* The list corrects its own scroll position, and the browser must not do it a second time. */
  overflow-anchor: none;

  &:focus-visible {
    ${focusRing}
    outline-offset: -3px;
  }
`

export const List = styled.div.attrs<{ $height: number }>(({ $height }) => ({ style: { height: `${$height}px` } }))`
  position: relative;
`

export const Row = styled.div.attrs<{ $top: number }>(({ $top }) => ({
  style: { transform: `translateY(${$top}px)` },
}))`
  position: absolute;
  inset-block-start: 0;
  inset-inline: 0;
  padding: ${({ theme }) => `${theme.eventCalendar.space.xxs} ${theme.eventCalendar.space.md}`};
`

export const Day = styled.h3<{ $isToday: boolean }>`
  margin: 0;
  padding-block: ${({ theme }) => `${theme.eventCalendar.space.md} ${theme.eventCalendar.space.xs}`};
  border-block-end: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
  color: ${({ theme, $isToday }) => ($isToday ? theme.eventCalendar.colors.accent : theme.eventCalendar.colors.text)};
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`
