import styled from 'styled-components'
import { button, card, token } from '../../theme/helpers'

export const Root = styled.div<{ $isError: boolean }>`
  ${card}
  display: flex;
  flex-wrap: wrap;
  gap: ${token((theme) => theme.space.md)};
  align-items: center;
  padding: ${token((theme) => `${theme.space.sm} ${theme.space.md}`)};
  border-color: ${({ $isError }) =>
    $isError ? token((theme) => theme.colors.danger) : token((theme) => theme.colors.border)};
  border-radius: ${token((theme) => theme.radius.md)};
  background: ${({ $isError }) =>
    $isError ? token((theme) => theme.colors.dangerSoft) : token((theme) => theme.colors.surfaceMuted)};
  color: ${({ $isError }) =>
    $isError ? token((theme) => theme.colors.danger) : token((theme) => theme.colors.textMuted)};
`

export const RetryButton = styled.button`
  ${button}
`
