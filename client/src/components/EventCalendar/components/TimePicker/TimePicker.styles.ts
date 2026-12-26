import styled from 'styled-components'
import { controlSurface, fieldError, fieldLabel, listbox, listboxOption } from '../../theme/helpers'

export const Root = styled.div`
  display: inline-flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.eventCalendar.space.xxs};
  min-width: 0;
`

export const Label = styled.label`
  ${fieldLabel}
`

export const Input = styled.input`
  ${controlSurface}
  width: 7rem;
  min-width: 0;
`

export const Error = styled.p`
  ${fieldError}
`

export const List = styled.ul`
  ${listbox}
`

export const Option = styled.li<{ $isActive: boolean }>`
  ${listboxOption}
`
