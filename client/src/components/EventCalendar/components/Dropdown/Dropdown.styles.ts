import styled from 'styled-components'
import { button, fieldLabel, listbox, listboxOption } from '../../theme/helpers'

export const Root = styled.div`
  display: inline-flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.eventCalendar.space.xxs};
  min-width: 0;
`

export const Label = styled.span`
  ${fieldLabel}
`

export const Trigger = styled.button`
  ${button}
  display: inline-flex;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  align-items: center;
  justify-content: space-between;
  text-align: start;
`

export const Arrow = styled.span`
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
`

export const List = styled.ul`
  ${listbox}
`

export const Option = styled.li<{ $isActive: boolean }>`
  ${listboxOption}
`
