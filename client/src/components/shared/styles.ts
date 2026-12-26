import styled, { css } from 'styled-components'

/** Theme custom properties. Applied on each component root, so components work without a provider. */
export const tokens = css`
  --kui-surface: #ffffff;
  --kui-surface-muted: #f4f5f7;
  --kui-surface-hover: #eceef2;
  --kui-text: #1b1f27;
  --kui-text-muted: #5a6271;
  --kui-border: #d5d9e0;
  --kui-border-strong: #7e8797;
  --kui-accent: #2457d6;
  --kui-accent-text: #ffffff;
  --kui-accent-soft: #e3ebff;
  --kui-danger: #b3211b;
  --kui-danger-soft: #fdeceb;
  --kui-highlight: #ffe58a;
  --kui-shadow: 0 8px 28px rgb(15 23 42 / 18%);
  --kui-backdrop: rgb(15 23 42 / 50%);

  @media (prefers-color-scheme: dark) {
    --kui-surface: #1a1d24;
    --kui-surface-muted: #232730;
    --kui-surface-hover: #2d323d;
    --kui-text: #eceef2;
    --kui-text-muted: #a5adbb;
    --kui-border: #383e4a;
    --kui-border-strong: #7f8898;
    --kui-accent: #8db0ff;
    --kui-accent-text: #101828;
    --kui-accent-soft: #293a63;
    --kui-danger: #ff9d96;
    --kui-danger-soft: #45211f;
    --kui-highlight: #6a5510;
    --kui-shadow: 0 8px 28px rgb(0 0 0 / 55%);
    --kui-backdrop: rgb(0 0 0 / 65%);
  }
`

export const focusRing = css`
  outline: 2px solid var(--kui-accent);
  outline-offset: 2px;
`

export const cardStyles = css`
  ${tokens}
  box-sizing: border-box;
  min-width: 0;
  padding: 1rem;
  border: 1px solid var(--kui-border);
  border-radius: 12px;
  background: var(--kui-surface);
  color: var(--kui-text);
  color-scheme: light dark;
  font-size: 0.9375rem;
  line-height: 1.45;
  letter-spacing: normal;
  text-align: start;

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }
`

export const buttonStyles = css`
  min-height: 2.25rem;
  padding: 0.375rem 0.75rem;
  border: 1px solid var(--kui-border-strong);
  border-radius: 8px;
  background: var(--kui-surface);
  color: var(--kui-text);
  font: inherit;
  cursor: pointer;

  &:hover:not([aria-disabled='true'], :disabled) {
    background: var(--kui-surface-hover);
  }

  &:focus-visible {
    ${focusRing}
  }

  &[aria-disabled='true'],
  &:disabled {
    border-color: var(--kui-border);
    color: var(--kui-text-muted);
    cursor: not-allowed;
    opacity: 0.65;
  }
`

export const Button = styled.button`
  ${buttonStyles}
`

export const VisuallyHidden = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`

/** A floating surface. useAnchoredPosition sets its coordinates. */
export const floatingStyles = css`
  position: fixed;
  inset: auto;
  z-index: 10;
  margin: 0;
  border: 1px solid var(--kui-border);
  border-radius: 10px;
  background: var(--kui-surface);
  color: var(--kui-text);
  box-shadow: var(--kui-shadow);
`
