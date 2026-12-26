import styled from 'styled-components'
import { floatingCard } from '../../theme/helpers'

export const Panel = styled.div`
  ${floatingCard}
  width: 18rem;

  &:focus {
    outline: none;
  }
`
