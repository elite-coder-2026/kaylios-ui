import styled from 'styled-components'
import { Button, cardStyles, focusRing } from '../shared/styles'

export const Card = styled.section`
  ${cardStyles}
`

export const Viewport = styled.div.attrs<{ $height: number | string }>(({ $height }) => ({
  style: { height: $height },
}))`
  position: relative;
  overflow: hidden auto;
  border: 1px solid var(--kui-border);
  border-radius: 8px;
  overscroll-behavior: contain;
  /* The list corrects its own scroll position, and the browser must not do it a second time. */
  overflow-anchor: none;

  &:focus-visible {
    ${focusRing}
  }
`

// Positions change on every scroll, so they are inline styles instead of generated classes.
export const Feed = styled.div.attrs<{ $height: number }>(({ $height }) => ({
  style: { height: $height },
}))`
  position: relative;
  overflow: hidden;
`

export const Rows = styled.div.attrs<{ $offset: number }>(({ $offset }) => ({
  style: { top: $offset },
}))`
  position: absolute;
  inset-inline: 0;
`

/** In normal flow, or absolutely placed when kept mounted outside the rendered range. */
export const Row = styled.div.attrs<{ $detachedTop: number | null }>(({ $detachedTop }) => ({
  style: $detachedTop === null ? undefined : { position: 'absolute', insetInline: 0, top: $detachedTop },
}))`
  /* Contains child margins, which would otherwise be missing from the measured height. */
  display: flow-root;

  &:focus-visible {
    ${focusRing}
    outline-offset: -2px;
  }
`

export const Message = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: center;
  justify-content: center;
  padding: 0.75rem;
  color: var(--kui-text-muted);
`

export const ErrorMessage = styled(Message)`
  color: var(--kui-danger);
`

export const RetryButton = Button
