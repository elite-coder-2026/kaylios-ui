import { css } from 'styled-components'

export const focusRing = css`
  outline: 2px solid ${({ theme }) => theme.eventCalendar.colors.accent};
  outline-offset: 2px;
`

export const card = css`
  box-sizing: border-box;
  min-width: 0;
  padding: ${({ theme }) => theme.eventCalendar.space.lg};
  border: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.lg};
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
  color: ${({ theme }) => theme.eventCalendar.colors.text};
  color-scheme: ${({ theme }) => theme.eventCalendar.colorScheme};
`

export const controlSurface = css`
  min-height: 2.25rem;
  padding: ${({ theme }) => `${theme.eventCalendar.space.xs} ${theme.eventCalendar.space.md}`};
  border: 1px solid ${({ theme }) => theme.eventCalendar.colors.borderStrong};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
  color: ${({ theme }) => theme.eventCalendar.colors.text};
  font: inherit;

  &:focus-visible {
    ${focusRing}
  }

  &[aria-invalid='true'] {
    border-color: ${({ theme }) => theme.eventCalendar.colors.danger};
  }
`

export const button = css`
  ${controlSurface}
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.eventCalendar.colors.surfaceHover};
  }
`

export const primaryButton = css`
  ${button}
  border-color: ${({ theme }) => theme.eventCalendar.colors.accent};
  background: ${({ theme }) => theme.eventCalendar.colors.accent};
  color: ${({ theme }) => theme.eventCalendar.colors.accentText};

  &:hover {
    background: ${({ theme }) => theme.eventCalendar.colors.accent};
    text-decoration: underline;
  }

  &:disabled {
    border-color: ${({ theme }) => theme.eventCalendar.colors.border};
    background: ${({ theme }) => theme.eventCalendar.colors.surfaceMuted};
    color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
    text-decoration: none;
    cursor: not-allowed;
  }
`

export const dangerButton = css`
  ${button}
  border-color: ${({ theme }) => theme.eventCalendar.colors.danger};
  color: ${({ theme }) => theme.eventCalendar.colors.danger};
`

/** A label around a native checkbox or radio button. */
export const choice = css`
  display: inline-flex;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  align-items: center;
  cursor: pointer;

  input {
    width: 1rem;
    height: 1rem;
    margin: 0;
    accent-color: ${({ theme }) => theme.eventCalendar.colors.accent};
  }

  input:focus-visible {
    ${focusRing}
  }
`

export const plainFieldset = css`
  min-width: 0;
  margin: 0;
  padding: 0;
  border: 0;
`

/** What the calendar and its dialogs share, so that they look the same in any host. */
export const contentBase = css`
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.md};
  line-height: 1.45;
  letter-spacing: normal;
  text-align: start;

  *,
  *::before,
  *::after {
    box-sizing: border-box;
  }

  @media (prefers-reduced-motion: reduce) {
    *,
    *::before,
    *::after {
      transition: none;
      animation: none;
    }
  }
`

/** A card above the page. `useAnchoredPosition` sets its coordinates. */
export const floatingCard = css`
  ${card}
  position: fixed;
  inset: auto;
  z-index: ${({ theme }) => theme.eventCalendar.zIndex.floating};
  margin: 0;
  overflow: auto;
  box-shadow: ${({ theme }) => theme.eventCalendar.shadow.floating};
`

export const listbox = css`
  ${floatingCard}
  padding: ${({ theme }) => theme.eventCalendar.space.xs};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  list-style: none;
`

export const listboxOption = css<{ $isActive: boolean }>`
  padding: ${({ theme }) => `${theme.eventCalendar.space.xs} ${theme.eventCalendar.space.sm}`};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.sm};
  background: ${({ theme, $isActive }) => ($isActive ? theme.eventCalendar.colors.accentSoft : 'transparent')};
  outline: ${({ theme, $isActive }) =>
    $isActive ? `2px solid ${theme.eventCalendar.colors.accent}` : 'none'};
  outline-offset: -2px;
  white-space: nowrap;
  cursor: pointer;

  &[aria-selected='true'] {
    font-weight: 600;
  }
`

export const fieldLabel = css`
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`

export const fieldError = css`
  margin: 0;
  color: ${({ theme }) => theme.eventCalendar.colors.danger};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`

export const visuallyHidden = css`
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`
