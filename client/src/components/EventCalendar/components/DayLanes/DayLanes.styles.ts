import styled from 'styled-components'
import { focusRing } from '../../theme/helpers'
import { LANE_REM } from './laneSize'

export const Root = styled.div`
  position: relative;
`

/** Starts in its own day's cell, and reaches over the cells of later days. */
export const Lane = styled.div.attrs<{ $lane: number; $columns: number }>(({ $lane, $columns }) => ({
  style: { top: `${$lane * LANE_REM}rem`, width: `${$columns * 100}%` },
}))`
  position: absolute;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.event};
  inset-inline-start: 0;
  height: ${LANE_REM}rem;
  padding: ${({ theme }) => theme.eventCalendar.space.xxs};
`

export const MoreButton = styled.button`
  width: 100%;
  height: 100%;
  padding: 0 ${({ theme }) => theme.eventCalendar.space.xs};
  overflow: hidden;
  border: 1px solid transparent;
  border-radius: ${({ theme }) => theme.eventCalendar.radius.sm};
  background: transparent;
  color: ${({ theme }) => theme.eventCalendar.colors.accent};
  font: inherit;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
  text-align: start;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.eventCalendar.colors.surfaceHover};
  }

  &:focus-visible {
    ${focusRing}
    outline-offset: 0;
  }
`
