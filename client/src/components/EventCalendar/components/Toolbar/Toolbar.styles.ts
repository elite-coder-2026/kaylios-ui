import styled from 'styled-components'
import { button } from '../../theme/helpers'

export const Root = styled.header`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.md};
  align-items: end;
`

export const Buttons = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.eventCalendar.space.xs};
`

export const Button = styled.button`
  ${button}
`

export const Title = styled.h2`
  flex: 1 1 12rem;
  margin: 0;
  color: inherit;
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.xl};
  line-height: 2.25rem;
`
