import styled from 'styled-components'
import { button, controlSurface, fieldError, fieldLabel, floatingCard, focusRing } from '../../theme/helpers'

export const Root = styled.div`
  display: inline-flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.eventCalendar.space.xxs};
  min-width: 0;
`

export const Label = styled.label`
  ${fieldLabel}
`

export const Row = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.eventCalendar.space.xs};
`

export const Input = styled.input`
  ${controlSurface}
  width: 8.5rem;
  min-width: 0;
`

export const IconButton = styled.button`
  ${button}
  padding-inline: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Error = styled.p`
  ${fieldError}
`

export const Panel = styled.div`
  ${floatingCard}
  padding: ${({ theme }) => theme.eventCalendar.space.md};
`

export const Header = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  align-items: center;
  justify-content: space-between;
  margin-block-end: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Month = styled.span`
  font-weight: 600;
`

export const Grid = styled.table`
  border-collapse: collapse;
`

export const Weekday = styled.th`
  padding: ${({ theme }) => theme.eventCalendar.space.xs};
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  font-weight: 500;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
`

export const Cell = styled.td`
  padding: 0;
`

export const Day = styled.button<{ $isSelected: boolean; $isToday: boolean }>`
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid
    ${({ theme, $isToday }) => ($isToday ? theme.eventCalendar.colors.borderStrong : 'transparent')};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme, $isSelected }) => ($isSelected ? theme.eventCalendar.colors.accent : 'transparent')};
  color: ${({ theme, $isSelected }) =>
    $isSelected ? theme.eventCalendar.colors.accentText : theme.eventCalendar.colors.text};
  font: inherit;
  font-weight: ${({ $isToday }) => ($isToday ? 700 : 400)};
  cursor: pointer;

  &:hover {
    background: ${({ theme, $isSelected }) =>
      $isSelected ? theme.eventCalendar.colors.accent : theme.eventCalendar.colors.surfaceHover};
  }

  &:focus-visible {
    ${focusRing}
  }
`
