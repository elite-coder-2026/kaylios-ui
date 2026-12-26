import styled from 'styled-components'
import { card } from '../../theme/helpers'
import { LANE_REM } from '../DayLanes/laneSize'

export const Lane = styled.div.attrs<{ $columns: number }>(({ $columns }) => ({
  style: { width: `${$columns * 100}%` },
}))`
  position: absolute;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.dragging};
  inset-block-start: 0;
  inset-inline-start: 0;
  height: ${LANE_REM}rem;
  padding: ${({ theme }) => theme.eventCalendar.space.xxs};
  pointer-events: none;
`

export const Block = styled.div.attrs<{ $top: number; $height: number }>(({ $top, $height }) => ({
  style: { top: `${$top}%`, height: `${$height}%` },
}))`
  position: absolute;
  /* Above the events, but below the sticky rows. */
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.now};
  inset-inline: 0;
  padding: 1px;
  pointer-events: none;
`

export const Card = styled.div<{ $isAllowed: boolean }>`
  ${card}
  height: 100%;
  padding: ${({ theme }) => `${theme.eventCalendar.space.xxs} ${theme.eventCalendar.space.xs}`};
  overflow: hidden;
  border: 2px ${({ $isAllowed }) => ($isAllowed ? 'solid' : 'dashed')}
    ${({ theme, $isAllowed }) => ($isAllowed ? theme.eventCalendar.colors.accent : theme.eventCalendar.colors.danger)};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.sm};
  background: ${({ theme, $isAllowed }) =>
    $isAllowed ? theme.eventCalendar.colors.accentSoft : theme.eventCalendar.colors.dangerSoft};
  box-shadow: ${({ theme }) => theme.eventCalendar.shadow.floating};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
  line-height: 1.3;
  /* Room for the sticky rows and the time gutter when move mode scrolls to the card. */
  scroll-margin: 8rem 1rem 2rem 6rem;
`

export const Title = styled.span`
  font-weight: 600;
`
