import { css } from 'styled-components'
import type { DefaultTheme } from 'styled-components'
import { lightTheme } from './lightTheme'
import type { GanttTheme } from './theme.types'

/** Reads a token in a style. The light theme applies where the application sets none. */
export const token =
  <T,>(select: (theme: GanttTheme) => T) =>
  ({ theme }: { theme: DefaultTheme }): T =>
    select(theme.gantt ?? lightTheme)

export const focusRing = css`
  outline: 2px solid ${token(({ colors }) => colors.accent)};
  outline-offset: 2px;
`

export const card = css`
  box-sizing: border-box;
  min-width: 0;
  padding: ${token(({ space }) => space.lg)};
  border: 1px solid ${token(({ colors }) => colors.border)};
  border-radius: ${token(({ radius }) => radius.lg)};
  background: ${token(({ colors }) => colors.surface)};
  color: ${token(({ colors }) => colors.text)};
  color-scheme: ${token(({ colorScheme }) => colorScheme)};
`

export const controlSurface = css`
  min-height: 2.25rem;
  padding: ${token(({ space }) => `${space.xs} ${space.md}`)};
  border: 1px solid ${token(({ colors }) => colors.borderStrong)};
  border-radius: ${token(({ radius }) => radius.md)};
  background: ${token(({ colors }) => colors.surface)};
  color: ${token(({ colors }) => colors.text)};
  font: inherit;

  &:focus-visible {
    ${focusRing}
  }

  &[aria-invalid='true'] {
    border-color: ${token(({ colors }) => colors.danger)};
  }
`

export const button = css`
  ${controlSurface}
  cursor: pointer;

  &:hover {
    background: ${token(({ colors }) => colors.surfaceHover)};
  }

  &[aria-disabled='true'] {
    border-color: ${token(({ colors }) => colors.border)};
    background: ${token(({ colors }) => colors.surface)};
    color: ${token(({ colors }) => colors.textMuted)};
    cursor: not-allowed;
  }
`

export const primaryButton = css`
  ${button}
  border-color: ${token(({ colors }) => colors.accent)};
  background: ${token(({ colors }) => colors.accent)};
  color: ${token(({ colors }) => colors.accentText)};

  &:hover {
    background: ${token(({ colors }) => colors.accent)};
    text-decoration: underline;
  }
`

export const dangerButton = css`
  ${button}
  border-color: ${token(({ colors }) => colors.danger)};
  color: ${token(({ colors }) => colors.danger)};
`

/** What the chart and its dialogs share, so that they look the same in any host. */
export const contentBase = css`
  font-size: ${token(({ fontSize }) => fontSize.md)};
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
  z-index: ${token(({ zIndex }) => zIndex.floating)};
  margin: 0;
  overflow: auto;
  box-shadow: ${token(({ shadow }) => shadow.floating)};
`

export const listbox = css`
  ${floatingCard}
  padding: ${token(({ space }) => space.xs)};
  border-radius: ${token(({ radius }) => radius.md)};
  list-style: none;
`

export const listboxOption = css<{ $isActive: boolean }>`
  padding: ${token(({ space }) => `${space.xs} ${space.sm}`)};
  border-radius: ${token(({ radius }) => radius.sm)};
  background: ${({ $isActive }) => ($isActive ? token(({ colors }) => colors.accentSoft) : 'transparent')};
  outline: ${({ $isActive }) => ($isActive ? token(({ colors }) => `2px solid ${colors.accent}`) : 'none')};
  outline-offset: -2px;
  white-space: nowrap;
  cursor: pointer;

  &[aria-selected='true'] {
    font-weight: 600;
  }
`

export const fieldLabel = css`
  color: ${token(({ colors }) => colors.textMuted)};
  font-size: ${token(({ fontSize }) => fontSize.sm)};
`

export const fieldError = css`
  margin: 0;
  color: ${token(({ colors }) => colors.danger)};
  font-size: ${token(({ fontSize }) => fontSize.sm)};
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
