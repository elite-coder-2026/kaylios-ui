import styled from 'styled-components'

export const Title = styled.h3`
  margin: 0;
  margin-block-end: ${({ theme }) => theme.eventCalendar.space.sm};
  color: inherit;
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.md};
`

export const List = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.xs};
  margin: 0;
  padding: 0;
  list-style: none;
`

export const Item = styled.li`
  min-width: 0;
`
