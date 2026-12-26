import styled from 'styled-components'
import { card, contentBase } from './theme/helpers'

export const Root = styled.section`
  ${card}
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.eventCalendar.space.lg};
  ${contentBase}
`

export const EmptyNote = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  text-align: center;
`
