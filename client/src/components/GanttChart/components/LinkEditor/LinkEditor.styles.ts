import styled from 'styled-components'
import { controlSurface, dangerButton, fieldError, fieldLabel, primaryButton, token } from '../../theme/helpers'

export const Form = styled.form`
  display: grid;
  gap: ${token(({ space }) => space.md)};
`

export const Names = styled.div`
  font-weight: 600;
  overflow-wrap: anywhere;
`

export const Field = styled.div`
  display: grid;
  gap: ${token(({ space }) => space.xs)};
`

export const Label = styled.label`
  ${fieldLabel}
`

export const Input = styled.input`
  ${controlSurface}
  width: 100%;
`

export const Hint = styled.div`
  ${fieldLabel}
`

export const Problem = styled.p`
  ${fieldError}
`

export const Buttons = styled.div`
  display: flex;
  justify-content: space-between;
  gap: ${token(({ space }) => space.sm)};
`

export const Save = styled.button`
  ${primaryButton}
`

export const Delete = styled.button`
  ${dangerButton}
`
