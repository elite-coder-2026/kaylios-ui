import styled from 'styled-components'
import { button, dangerButton } from '../../theme/helpers'

export const Root = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.md};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`

export const Title = styled.h3<{ $color: string | undefined }>`
  margin: 0;
  padding-inline-start: ${({ theme }) => theme.eventCalendar.space.sm};
  border-inline-start: 4px solid ${({ theme, $color }) => $color ?? theme.eventCalendar.colors.accent};
  color: inherit;
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.lg};
  overflow-wrap: anywhere;
`

export const Facts = styled.dl`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  margin: 0;
  overflow-wrap: anywhere;

  dt {
    color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
    font-size: ${({ theme }) => theme.eventCalendar.fontSize.xs};
  }

  dd {
    margin: 0;
    white-space: pre-line;
  }
`

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Button = styled.button`
  ${button}
`

export const DeleteButton = styled.button`
  ${dangerButton}
`
