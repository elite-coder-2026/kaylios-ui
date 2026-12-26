import { render, screen } from '@testing-library/react'
import styled, { ThemeProvider } from 'styled-components'
import { describe, expect, it } from 'vitest'
import { darkTheme } from './darkTheme'
import { card, focusRing } from './helpers'
import { lightTheme } from './lightTheme'
import type { CalendarColors } from './theme.types'

const luminance = (hex: string): number => {
  if (!/^#[\da-f]{6}$/i.test(hex)) throw new Error(`Expected #rrggbb, got ${hex}`)
  const channel = (offset: number): number => {
    const value = Number.parseInt(hex.slice(offset, offset + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

const contrast = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}

type ColorName = keyof CalendarColors

const surfaces: ColorName[] = ['surface', 'surfaceMuted', 'surfaceHover', 'accentSoft']
const onSurfaces = (color: ColorName): [ColorName, ColorName][] =>
  surfaces.map((surface) => [color, surface])

const textPairs: [ColorName, ColorName][] = [
  ...onSurfaces('text'),
  ...onSurfaces('textMuted'),
  ...onSurfaces('accent'),
  ...onSurfaces('danger'),
  ...onSurfaces('warning'),
  ...onSurfaces('success'),
  ['accentText', 'accent'],
  ['text', 'dangerSoft'],
  ['danger', 'dangerSoft'],
  ['text', 'warningSoft'],
  ['warning', 'warningSoft'],
]

const graphicPairs: [ColorName, ColorName][] = [...onSurfaces('borderStrong'), ...onSurfaces('now')]

const Card = styled.div`
  ${card}
`
const Ringed = styled.div`
  ${focusRing}
`

describe.each([
  ['light', lightTheme],
  ['dark', darkTheme],
])('%s theme', (_name, theme) => {
  it('checks a known contrast ratio', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21)
    expect(contrast('#777777', '#ffffff')).toBeCloseTo(4.48, 2)
  })

  it.each(textPairs)('meets AA for text: %s on %s', (text, background) => {
    expect(contrast(theme.colors[text], theme.colors[background])).toBeGreaterThanOrEqual(4.5)
  })

  it.each(graphicPairs)('meets AA for graphics: %s on %s', (color, background) => {
    expect(contrast(theme.colors[color], theme.colors[background])).toBeGreaterThanOrEqual(3)
  })

  it.each(Object.entries(theme.eventColors))('shows the event color %s on its surface', (_color, value) => {
    expect(contrast(value, theme.colors.surface)).toBeGreaterThanOrEqual(3)
  })

  it('feeds the shared helpers', () => {
    render(
      <ThemeProvider theme={{ eventCalendar: theme }}>
        <Card>Card</Card>
        <Ringed>Ringed</Ringed>
      </ThemeProvider>,
    )
    const styles = getComputedStyle(screen.getByText('Card'))
    // jsdom resolves 1rem to pixels.
    expect(styles.padding).toBe('16px')
    expect(styles.borderRadius).toBe(theme.radius.lg)
    expect(styles.colorScheme).toBe(theme.colorScheme)
    expect(getComputedStyle(screen.getByText('Ringed')).outlineOffset).toBe('2px')
  })
})
