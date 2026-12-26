import styled from 'styled-components'
import { card } from '../../theme/helpers'

export const Root = styled.section`
  ${card}
  padding: ${({ theme }) => `${theme.eventCalendar.space.sm} ${theme.eventCalendar.space.md}`};
  border-color: ${({ theme }) => theme.eventCalendar.colors.warning};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme }) => theme.eventCalendar.colors.warningSoft};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`

export const Title = styled.h3`
  margin: 0;
  color: ${({ theme }) => theme.eventCalendar.colors.warning};
  font-weight: 600;
  font-size: inherit;
`

export const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`
