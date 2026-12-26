import styled, { css } from 'styled-components'
import { LANE_REM } from '../../components/DayLanes/laneSize'
import { card, focusRing, visuallyHidden } from '../../theme/helpers'

export const MAX_LANES = 4
const DAY_NUMBER_REM = 2

export const Root = styled.div`
  ${card}
  padding: 0;
  overflow: hidden;
`

export const Hint = styled.p`
  ${visuallyHidden}
`

const row = css<{ $columns: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $columns }) => $columns}, minmax(0, 1fr));
`

export const HeaderRow = styled.div<{ $columns: number }>`
  ${row}
  background: ${({ theme }) => theme.eventCalendar.colors.surfaceMuted};
`

export const Weekday = styled.div`
  padding: ${({ theme }) => theme.eventCalendar.space.sm};
  overflow: hidden;
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
  text-align: center;
  text-overflow: ellipsis;
`

export const Week = styled.div<{ $columns: number }>`
  ${row}
  height: ${DAY_NUMBER_REM + MAX_LANES * LANE_REM + 0.25}rem;
  border-block-start: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
`

export const Day = styled.div<{ $isOutside: boolean }>`
  min-width: 0;
  background: ${({ theme, $isOutside }) =>
    $isOutside ? theme.eventCalendar.colors.surfaceMuted : theme.eventCalendar.colors.surface};

  &:not(:first-child) {
    border-inline-start: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
  }

  &:focus-visible {
    ${focusRing}
    outline-offset: -3px;
  }
`

export const DayNumber = styled.div<{ $isToday: boolean; $isOutside: boolean }>`
  display: grid;
  place-items: center;
  width: 1.625rem;
  height: 1.625rem;
  margin: 0.1875rem;
  border-radius: ${({ theme }) => theme.eventCalendar.radius.full};
  background: ${({ theme, $isToday }) => ($isToday ? theme.eventCalendar.colors.accent : 'transparent')};
  color: ${({ theme, $isToday, $isOutside }) => {
    const { accentText, textMuted, text } = theme.eventCalendar.colors
    if ($isToday) return accentText
    return $isOutside ? textMuted : text
  }};
  font-weight: ${({ $isToday }) => ($isToday ? 700 : 400)};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`

export const Grid = styled.div`
  /* Dragging over empty days must not select their text. */
  user-select: none;
`
