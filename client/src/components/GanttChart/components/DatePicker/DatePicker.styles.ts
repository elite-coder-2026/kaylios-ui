import styled from 'styled-components'
import { button, controlSurface, fieldError, fieldLabel, floatingCard, focusRing, token } from '../../theme/helpers'

export const Root = styled.div`
  display: inline-flex;
  flex-direction: column;
  gap: ${token((theme) => theme.space.xxs)};
  min-width: 0;
`

export const Label = styled.label`
  ${fieldLabel}
`

export const Row = styled.div`
  display: flex;
  align-items: end;
  gap: ${token((theme) => theme.space.xs)};
`

export const Input = styled.input`
  ${controlSurface}
  box-sizing: border-box;
  width: 100%;
  min-width: 0;
`

export const IconButton = styled.button`
  ${button}
  padding-inline: ${token((theme) => theme.space.sm)};
`

export const Error = styled.p`
  ${fieldError}
`

export const Panel = styled.div`
  ${floatingCard}
  padding: ${token((theme) => theme.space.md)};
`

export const Header = styled.div`
  display: flex;
  gap: ${token((theme) => theme.space.sm)};
  align-items: center;
  justify-content: space-between;
  margin-block-end: ${token((theme) => theme.space.sm)};
`

export const Month = styled.span`
  font-weight: 600;
`

export const Grid = styled.table`
  border-collapse: collapse;
`

export const Weekday = styled.th`
  padding: ${token((theme) => theme.space.xs)};
  color: ${token((theme) => theme.colors.textMuted)};
  font-weight: 500;
  font-size: ${token((theme) => theme.fontSize.xs)};
`

export const Cell = styled.td`
  padding: 0;
`

export const Day = styled.button<{ $isSelected: boolean; $isToday: boolean }>`
  width: 2.25rem;
  height: 2.25rem;
  padding: 0;
  border: 1px solid
    ${({ $isToday }) => ($isToday ? token((theme) => theme.colors.borderStrong) : 'transparent')};
  border-radius: ${token((theme) => theme.radius.md)};
  background: ${({ $isSelected }) => ($isSelected ? token((theme) => theme.colors.accent) : 'transparent')};
  color: ${({ $isSelected }) =>
    $isSelected ? token((theme) => theme.colors.accentText) : token((theme) => theme.colors.text)};
  font: inherit;
  font-weight: ${({ $isToday }) => ($isToday ? 700 : 400)};
  cursor: pointer;

  &:hover {
    background: ${({ $isSelected }) =>
      $isSelected ? token((theme) => theme.colors.accent) : token((theme) => theme.colors.surfaceHover)};
  }

  &:focus-visible {
    ${focusRing}
  }
`

export const Fields = styled.div<{ $width: string }>`
  display: flex;
  flex: 0 1 ${({ $width }) => $width};
  flex-direction: column;
  gap: ${token((theme) => theme.space.xxs)};
  min-width: 0;
`
