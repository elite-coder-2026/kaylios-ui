import styled from 'styled-components'
import { floatingCard, token } from '../../theme/helpers'

export const Card = styled.div`
  ${floatingCard}
  width: max-content;
  max-width: 22rem;
  padding: ${token(({ space }) => `${space.sm} ${space.md}`)};
  border-radius: ${token(({ radius }) => radius.md)};
  font-size: ${token(({ fontSize }) => fontSize.sm)};
`
