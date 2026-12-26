import styled, { css } from 'styled-components'
import { LANE_REM } from '../../components/DayLanes/laneSize'
import { card, focusRing, visuallyHidden } from '../../theme/helpers'

export const HOUR_REM = 3
const GUTTER_REM = 5.5

export const Root = styled.div`
  ${card}
  padding: 0;
  overflow: hidden;
`

export const Hint = styled.p`
  ${visuallyHidden}
`

export const Scroller = styled.div`
  position: relative;
  max-height: 42rem;
  overflow: auto;
  overscroll-behavior: contain;
`

/** Never narrower than readable columns, so that small screens scroll sideways. */
export const Grid = styled.div<{ $columns: number }>`
  min-width: ${({ $columns }) => GUTTER_REM + $columns * 6}rem;
  /* Dragging over empty time must not select text. */
  user-select: none;
`

/** Holds the day names and the all-day row, which stay in place together. */
export const StickyRows = styled.div`
  position: sticky;
  top: 0;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.stickyCorner};
  border-block-end: 1px solid ${({ theme }) => theme.eventCalendar.colors.borderStrong};
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
`

const row = css<{ $columns: number }>`
  display: grid;
  grid-template-columns: ${GUTTER_REM}rem repeat(${({ $columns }) => $columns}, minmax(0, 1fr));
`

export const Row = styled.div<{ $columns: number }>`
  ${row}
`

const stickyStart = css`
  position: sticky;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.sticky};
  inset-inline-start: 0;
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
  text-align: end;
`

export const RowHeader = styled.div`
  ${stickyStart}
  padding: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Gutter = styled.div`
  ${stickyStart}
`

export const HourLabel = styled.span.attrs<{ $top: number }>(({ $top }) => ({ style: { top: `${$top}%` } }))`
  position: absolute;
  inset-inline-end: ${({ theme }) => theme.eventCalendar.space.sm};
  white-space: nowrap;
  transform: translateY(-50%);

  /* The first label would be cut off if it were centered on its line. */
  &:first-child {
    transform: none;
  }
`

export const Swatch = styled.span<{ $color: string }>`
  display: inline-block;
  width: 0.75rem;
  height: 0.75rem;
  margin-inline-end: ${({ theme }) => theme.eventCalendar.space.xs};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.full};
  background: ${({ $color }) => $color};
`

export const ColumnName = styled.div<{ $isToday: boolean }>`
  padding: ${({ theme }) => theme.eventCalendar.space.sm};
  overflow: hidden;
  border-inline-start: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
  background: ${({ theme, $isToday }) =>
    $isToday ? theme.eventCalendar.colors.accentSoft : theme.eventCalendar.colors.surface};
  font-weight: ${({ $isToday }) => ($isToday ? 700 : 500)};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
  text-align: center;
  text-overflow: ellipsis;
  white-space: nowrap;
`

const cell = css`
  min-width: 0;
  border-inline-start: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};

  &:focus-visible {
    ${focusRing}
    outline-offset: -3px;
  }
`

export const AllDayCell = styled.div.attrs<{ $lanes: number }>(({ $lanes }) => ({
  style: { height: `${$lanes * LANE_REM}rem` },
}))`
  ${cell}
  border-block-start: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
`

export const Body = styled.div.attrs<{ $minutes: number }>(({ $minutes }) => ({
  style: { height: `${($minutes / 60) * HOUR_REM}rem` },
}))<{ $columns: number }>`
  ${row}
`

export const Column = styled.div<{ $isShaded: boolean }>`
  ${cell}
  position: relative;
  background: ${({ theme, $isShaded }) =>
    $isShaded ? theme.eventCalendar.colors.surfaceMuted : theme.eventCalendar.colors.surface};
`

interface BandProps {
  $top: number
  $height: number
}

const band = ({ $top, $height }: BandProps) => ({ style: { top: `${$top}%`, height: `${$height}%` } })

export const Business = styled.div.attrs<BandProps>(band)`
  position: absolute;
  inset-inline: 0;
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
`

/** Clock times that do not exist on this day. */
export const Missing = styled.div.attrs<BandProps>(band)`
  position: absolute;
  inset-inline: 0;
  background: repeating-linear-gradient(
    135deg,
    ${({ theme }) => theme.eventCalendar.colors.surfaceMuted} 0 6px,
    ${({ theme }) => theme.eventCalendar.colors.border} 6px 8px
  );
`

export const HourLine = styled.div.attrs<{ $top: number }>(({ $top }) => ({ style: { top: `${$top}%` } }))`
  position: absolute;
  inset-inline: 0;
  border-block-start: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
`

export const Slot = styled.div.attrs<BandProps & { $start: number; $width: number }>(
  ({ $top, $height, $start, $width }) => ({
    style: {
      top: `${$top}%`,
      height: `${$height}%`,
      insetInlineStart: `${$start}%`,
      width: `${$width}%`,
    },
  }),
)`
  position: absolute;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.event};
  padding: 1px;
`

export const NowLine = styled.div.attrs<{ $top: number }>(({ $top }) => ({ style: { top: `${$top}%` } }))`
  position: absolute;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.now};
  inset-inline: 0;
  border-block-start: 2px solid ${({ theme }) => theme.eventCalendar.colors.now};
  pointer-events: none;

  &::before {
    position: absolute;
    inset-block-start: -5px;
    inset-inline-start: -4px;
    width: 8px;
    height: 8px;
    border-radius: ${({ theme }) => theme.eventCalendar.radius.full};
    background: ${({ theme }) => theme.eventCalendar.colors.now};
    content: '';
  }
`

export const OutsideNote = styled.div<{ $side: 'top' | 'bottom' }>`
  ${card}
  position: absolute;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.now};
  inset-block: ${({ $side }) => ($side === 'top' ? '2px auto' : 'auto 2px')};
  inset-inline-end: 2px;
  padding: 0 ${({ theme }) => theme.eventCalendar.space.xs};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.full};
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
  pointer-events: none;
`
