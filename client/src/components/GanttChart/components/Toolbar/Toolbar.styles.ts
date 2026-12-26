import styled from 'styled-components'
import { button, token } from '../../theme/helpers'

export const Root = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${token(({ space }) => space.md)};
`

export const Group = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${token(({ space }) => space.xs)};
`

export const Button = styled.button`
  ${button}
  font-size: ${token(({ fontSize }) => fontSize.sm)};
`
