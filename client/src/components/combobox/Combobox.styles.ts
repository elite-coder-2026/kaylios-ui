import styled from 'styled-components'
import { buttonStyles, cardStyles, floatingStyles, focusRing } from '../shared/styles'

export const Card = styled.div`
  ${cardStyles}
`

export const Label = styled.label`
  display: block;
  margin-bottom: 0.375rem;
  font-weight: 600;
`

export const Control = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
  align-items: center;
  min-height: 2.75rem;
  padding: 0.3125rem 0.5rem;
  border: 1px solid var(--kui-border-strong);
  border-radius: 8px;
  background: var(--kui-surface);
  cursor: text;

  &:has(input:focus-visible) {
    ${focusRing}
  }

  &[data-invalid='true'] {
    border-color: var(--kui-danger);
  }

  &[data-disabled='true'] {
    background: var(--kui-surface-muted);
    cursor: not-allowed;
  }
`

export const Input = styled.input`
  flex: 1 1 8rem;
  min-width: 0;
  height: 2rem;
  padding: 0 0.25rem;
  border: 0;
  outline: 0;
  background: transparent;
  color: inherit;
  /* 16px stops iOS from zooming the page on focus. */
  font: inherit;
  font-size: 1rem;

  &::placeholder {
    color: var(--kui-text-muted);
  }

  &:disabled {
    cursor: not-allowed;
  }
`

export const Tag = styled.span`
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  padding-inline-start: 0.5rem;
  border-radius: 6px;
  background: var(--kui-accent-soft);
`

export const TagLabel = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const IconButton = styled.button`
  flex: none;
  width: 1.75rem;
  height: 1.75rem;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 1;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: var(--kui-surface-hover);
  }

  &:focus-visible {
    ${focusRing}
    outline-offset: -2px;
  }

  &:disabled {
    cursor: not-allowed;
    opacity: 0.6;
  }
`

export const Popup = styled.div`
  ${floatingStyles}
  padding: 0.25rem;
  overflow-y: auto;
  overscroll-behavior: contain;
`

export const List = styled.ul`
  margin: 0;
  padding: 0;
  list-style: none;
`

export const Item = styled.li`
  display: flex;
  gap: 0.5rem;
  justify-content: space-between;
  padding: 0.5rem 0.625rem;
  border-radius: 6px;
  cursor: pointer;
  overflow-wrap: anywhere;

  &[data-active='true'] {
    background: var(--kui-accent-soft);
    box-shadow: inset 0 0 0 2px var(--kui-accent);
  }

  &[aria-selected='true'] {
    font-weight: 600;
  }

  &[aria-disabled='true'] {
    color: var(--kui-text-muted);
    cursor: not-allowed;
    opacity: 0.65;
  }

  mark {
    border-radius: 2px;
    background: var(--kui-highlight);
    color: inherit;
  }
`

export const Description = styled.span`
  display: block;
  color: var(--kui-text-muted);
  font-size: 0.8125rem;
  font-weight: 400;
`

export const StatusRow = styled.div`
  display: flex;
  gap: 0.75rem;
  align-items: center;
  justify-content: space-between;
  padding: 0.5rem 0.625rem;
  color: var(--kui-text-muted);
`

export const RetryButton = styled.button`
  ${buttonStyles}
`

export const ErrorText = styled.p`
  margin: 0.375rem 0 0;
  color: var(--kui-danger);
  font-size: 0.875rem;
`
