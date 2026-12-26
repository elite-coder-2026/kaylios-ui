import styled from 'styled-components'
import { button, card } from '../../theme/helpers'

export const List = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  margin: 0;
  padding: 0;
  list-style: none;
`

export const Item = styled.li`
  ${card}
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  align-items: center;
  padding: ${({ theme }) => `${theme.eventCalendar.space.sm} ${theme.eventCalendar.space.md}`};
  border-color: ${({ theme }) => theme.eventCalendar.colors.danger};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme }) => theme.eventCalendar.colors.dangerSoft};
  color: ${({ theme }) => theme.eventCalendar.colors.danger};
`

export const Message = styled.span`
  flex: 1 1 12rem;
  overflow-wrap: anywhere;
`

export const Button = styled.button`
  ${button}
`
