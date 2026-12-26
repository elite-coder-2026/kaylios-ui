import styled, { keyframes } from 'styled-components'
import { buttonStyles, cardStyles, focusRing } from '../shared/styles'

const spin = keyframes`
  to { transform: rotate(360deg); }
`

export const Card = styled.div`
  ${cardStyles}
`

export const Title = styled.div`
  margin-bottom: 0.5rem;
  font-weight: 600;
`

export const ErrorMessage = styled.p`
  margin: 0;
  padding: 0.75rem;
  border-radius: 8px;
  background: var(--kui-danger-soft);
  color: var(--kui-danger);
  overflow-wrap: anywhere;
`

export const Viewport = styled.div`
  position: relative;
  overflow: hidden auto;
  border: 1px solid var(--kui-border);
  border-radius: 8px;
  overscroll-behavior: contain;
  /* Rows move under the pointer while scrolling, so anchoring would fight virtualization. */
  overflow-anchor: none;

  &:focus-visible {
    ${focusRing}
  }
`

export const Sizer = styled.div`
  position: relative;
  width: 100%;
`

export const Row = styled.div`
  position: absolute;
  inset-inline: 0;
  top: 0;
  display: flex;
  gap: 0.375rem;
  align-items: center;
  padding-inline-end: 0.5rem;
  cursor: default;
  user-select: none;

  &:hover {
    background: var(--kui-surface-muted);
  }

  [role='tree']:focus-visible &[data-active='true'] {
    background: var(--kui-accent-soft);
    box-shadow: inset 0 0 0 2px var(--kui-accent);
  }

  &[data-active='true'] {
    background: var(--kui-surface-hover);
  }

  &[aria-disabled='true'] {
    color: var(--kui-text-muted);
  }
`

export const Twisty = styled.span`
  display: grid;
  flex: none;
  place-items: center;
  width: 1.5rem;
  height: 100%;
  color: var(--kui-text-muted);
  font-size: 0.75rem;

  &[data-part='twisty'] {
    cursor: pointer;
  }

  &[data-expanded='true'] > span {
    transform: rotate(90deg);
  }
`

export const Spinner = styled.span`
  width: 0.875rem;
  height: 0.875rem;
  border: 2px solid var(--kui-border-strong);
  border-top-color: transparent;
  border-radius: 50%;
  animation: ${spin} 800ms linear infinite;

  @media (prefers-reduced-motion: reduce) {
    animation: none;
  }
`

export const Checkbox = styled.span`
  display: grid;
  flex: none;
  place-items: center;
  width: 1.125rem;
  height: 1.125rem;
  border: 1.5px solid var(--kui-border-strong);
  border-radius: 4px;
  background: var(--kui-surface);
  color: var(--kui-accent-text);
  font-size: 0.75rem;
  font-weight: 700;
  line-height: 1;
  cursor: pointer;

  &[data-state='checked'],
  &[data-state='mixed'] {
    border-color: var(--kui-accent);
    background: var(--kui-accent);
  }

  [aria-disabled='true'] > & {
    cursor: not-allowed;
    opacity: 0.55;
  }
`

export const Label = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const StatusLabel = styled(Label)`
  color: var(--kui-text-muted);

  &[data-error='true'] {
    color: var(--kui-danger);
  }
`

export const RetryButton = styled.button`
  ${buttonStyles}
  flex: none;
  min-height: 0;
  padding: 0 0.5rem;
`
