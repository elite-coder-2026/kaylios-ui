import styled from 'styled-components'
import { button, controlSurface, fieldError, fieldLabel, primaryButton, token } from '../../theme/helpers'

export const Form = styled.form`
  display: grid;
  gap: ${token(({ space }) => space.md)};
`

/** Side by side where there is room. */
export const Pair = styled.div`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(14rem, 100%), 1fr));
  gap: ${token(({ space }) => space.md)};
  align-items: start;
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

export const Dates = styled.div`
  color: ${token(({ colors }) => colors.textMuted)};
`

export const Conflict = styled.div`
  color: ${token(({ colors }) => colors.danger)};
`

export const Cancel = styled.button`
  ${button}
`

export const Save = styled.button`
  ${primaryButton}
`
