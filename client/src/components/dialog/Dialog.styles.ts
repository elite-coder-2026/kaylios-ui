import styled, { keyframes } from 'styled-components'
import { cardStyles, focusRing } from '../shared/styles'

const fadeIn = keyframes`
  from { opacity: 0; }
`
const fadeOut = keyframes`
  to { opacity: 0; }
`
const riseIn = keyframes`
  from { opacity: 0; transform: translateY(12px) scale(0.98); }
`
const sinkOut = keyframes`
  to { opacity: 0; transform: translateY(12px) scale(0.98); }
`

export const Backdrop = styled.div`
  --kui-backdrop: rgb(15 23 42 / 50%);
  position: fixed;
  inset: 0;
  display: grid;
  grid-template-rows: minmax(0, 1fr);
  grid-template-columns: minmax(0, 32rem);
  align-items: center;
  justify-content: center;
  /* Dialog.tsx sets the insets, which keep the panel above an on-screen keyboard. */
  padding: calc(0.75rem + var(--dialog-inset-top, 0px)) 0.75rem
    calc(0.75rem + var(--dialog-inset-bottom, 0px));
  background: var(--kui-backdrop);
  animation: ${fadeIn} 180ms ease-out;

  @media (prefers-color-scheme: dark) {
    --kui-backdrop: rgb(0 0 0 / 65%);
  }

  &[data-state='closing'] {
    pointer-events: none;
    animation: ${fadeOut} 180ms ease-in forwards;
  }

  @media (prefers-reduced-motion: reduce) {
    &,
    &[data-state='closing'] {
      animation: none;
    }
  }
`

export const Panel = styled.div`
  ${cardStyles}
  display: flex;
  flex-direction: column;
  max-height: 100%;
  padding: 1.25rem;
  box-shadow: var(--kui-shadow);
  animation: ${riseIn} 180ms ease-out;

  &[data-state='closing'] {
    animation: ${sinkOut} 180ms ease-in forwards;
  }

  &:focus-visible {
    ${focusRing}
  }

  @media (prefers-reduced-motion: reduce) {
    &,
    &[data-state='closing'] {
      animation: none;
    }
  }
`

export const Header = styled.div`
  display: flex;
  flex: none;
  gap: 0.75rem;
  align-items: flex-start;
  justify-content: space-between;
  padding-bottom: 0.75rem;
`

export const Title = styled.h2`
  margin: 0;
  color: var(--kui-text);
  font-size: 1.1875rem;
  font-weight: 600;
  line-height: 1.35;
  letter-spacing: normal;
  overflow-wrap: anywhere;
`

export const Description = styled.p`
  margin: 0.25rem 0 0;
  color: var(--kui-text-muted);
`

export const CloseButton = styled.button`
  flex: none;
  width: 2.25rem;
  height: 2.25rem;
  border: 0;
  border-radius: 8px;
  background: transparent;
  color: inherit;
  font-size: 1.375rem;
  line-height: 1;
  cursor: pointer;

  &:hover {
    background: var(--kui-surface-hover);
  }

  &:focus-visible {
    ${focusRing}
  }

  &[aria-disabled='true'] {
    cursor: progress;
    opacity: 0.6;
  }
`

export const Body = styled.div`
  flex: 1 1 auto;
  min-height: 0;
  /* Room for focus rings, which overflow would otherwise clip. */
  margin: 0 -0.375rem;
  padding: 0.375rem;
  overflow-y: auto;
  overscroll-behavior: contain;
`

export const Footer = styled.div`
  display: flex;
  flex: none;
  flex-wrap: wrap;
  gap: 0.5rem;
  justify-content: flex-end;
  padding-top: 0.75rem;
`
