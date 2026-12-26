import styled from 'styled-components'
import { button, card, token } from '../../theme/helpers'

export const List = styled.ul`
  display: grid;
  gap: ${token((theme) => theme.space.sm)};
  margin: 0;
  padding: 0;
  list-style: none;
`

export const Item = styled.li`
  ${card}
  display: flex;
  flex-wrap: wrap;
  gap: ${token((theme) => theme.space.sm)};
  align-items: center;
  padding: ${token((theme) => `${theme.space.sm} ${theme.space.md}`)};
  border-color: ${token((theme) => theme.colors.danger)};
  border-radius: ${token((theme) => theme.radius.md)};
  background: ${token((theme) => theme.colors.dangerSoft)};
  color: ${token((theme) => theme.colors.danger)};
`

export const Message = styled.span`
  flex: 1 1 12rem;
  overflow-wrap: anywhere;
`

export const Button = styled.button`
  ${button}
`
