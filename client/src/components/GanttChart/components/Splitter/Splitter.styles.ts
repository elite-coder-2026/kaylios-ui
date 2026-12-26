import styled from 'styled-components'
import { focusRing, token } from '../../theme/helpers'

export const Handle = styled.div`
  position: relative;
  z-index: ${token(({ zIndex }) => zIndex.stickyCorner)};
  flex: none;
  width: 7px;
  border-inline: 1px solid ${token(({ colors }) => colors.borderStrong)};
  background: ${token(({ colors }) => colors.surfaceMuted)};
  cursor: col-resize;
  touch-action: none;

  &:hover {
    background: ${token(({ colors }) => colors.accent)};
  }

  &:focus-visible {
    ${focusRing}
    outline-offset: 0;
    background: ${token(({ colors }) => colors.accent)};
  }
`
