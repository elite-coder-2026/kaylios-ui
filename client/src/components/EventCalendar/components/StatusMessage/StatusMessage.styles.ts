import styled from 'styled-components'
import { button, card } from '../../theme/helpers'

export const Root = styled.div<{ $isError: boolean }>`
  ${card}
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.md};
  align-items: center;
  padding: ${({ theme }) => `${theme.eventCalendar.space.sm} ${theme.eventCalendar.space.md}`};
  border-color: ${({ theme, $isError }) =>
    $isError ? theme.eventCalendar.colors.danger : theme.eventCalendar.colors.border};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme, $isError }) =>
    $isError ? theme.eventCalendar.colors.dangerSoft : theme.eventCalendar.colors.surfaceMuted};
  color: ${({ theme, $isError }) =>
    $isError ? theme.eventCalendar.colors.danger : theme.eventCalendar.colors.textMuted};
`

export const RetryButton = styled.button`
  ${button}
`
