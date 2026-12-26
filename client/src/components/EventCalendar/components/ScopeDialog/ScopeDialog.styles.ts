import styled from 'styled-components'
import { button, choice, dangerButton, plainFieldset, primaryButton } from '../../theme/helpers'

export const Options = styled.fieldset`
  ${plainFieldset}
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Legend = styled.legend`
  padding: 0;
  margin-block-end: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Option = styled.label`
  ${choice}
`

export const Cancel = styled.button`
  ${button}
`

export const Save = styled.button`
  ${primaryButton}
`

export const Delete = styled.button`
  ${dangerButton}
`
