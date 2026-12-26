import styled from 'styled-components'
import {
  button,
  card,
  choice,
  controlSurface,
  fieldError,
  fieldLabel,
  focusRing,
  plainFieldset,
  primaryButton,
} from '../../theme/helpers'

export const Form = styled.form`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.lg};
`

export const Row = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.md};
  align-items: start;
`

export const Fieldset = styled.fieldset`
  ${plainFieldset}
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Legend = styled.legend`
  ${fieldLabel}
  padding: 0;
  margin-block-end: ${({ theme }) => theme.eventCalendar.space.xxs};
`

export const Field = styled.div<{ $isNarrow: boolean }>`
  display: grid;
  flex: ${({ $isNarrow }) => ($isNarrow ? 'none' : '1 1 14rem')};
  gap: ${({ theme }) => theme.eventCalendar.space.xxs};
  min-width: 0;
`

export const Label = styled.label`
  ${fieldLabel}
`

export const Input = styled.input<{ $isNarrow: boolean }>`
  ${controlSurface}
  width: ${({ $isNarrow }) => ($isNarrow ? '5rem' : '100%')};
  min-width: 0;
`

export const TextArea = styled.textarea`
  ${controlSurface}
  width: 100%;
  min-height: 5rem;
  resize: vertical;
`

export const Error = styled.p`
  ${fieldError}
`

/** Holds focus after a refused save, so that the reason is read out. */
export const Problem = styled.p`
  ${card}
  margin: 0;
  padding: ${({ theme }) => `${theme.eventCalendar.space.sm} ${theme.eventCalendar.space.md}`};
  border-color: ${({ theme }) => theme.eventCalendar.colors.danger};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme }) => theme.eventCalendar.colors.dangerSoft};
  color: ${({ theme }) => theme.eventCalendar.colors.danger};

  &:focus-visible {
    ${focusRing}
  }
`

export const Choice = styled.label`
  ${choice}
`

export const Swatch = styled.span<{ $color: string | undefined }>`
  width: 1.25rem;
  height: 1.25rem;
  border: 1px solid ${({ theme }) => theme.eventCalendar.colors.borderStrong};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.sm};
  background: ${({ theme, $color }) => $color ?? theme.eventCalendar.colors.accent};
`

export const Attendees = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.xs};
  margin: 0;
  padding: 0;
  list-style: none;

  li {
    display: flex;
    gap: ${({ theme }) => theme.eventCalendar.space.sm};
    align-items: center;
    justify-content: space-between;
    overflow-wrap: anywhere;
  }
`

export const Button = styled.button`
  ${button}
`

export const Save = styled.button`
  ${primaryButton}
`
