import 'styled-components'

export interface CalendarColors {
  surface: string
  surfaceMuted: string
  surfaceHover: string
  text: string
  textMuted: string
  border: string
  /** Outlines of controls. At least 3:1 against every surface. */
  borderStrong: string
  accent: string
  /** Text on `accent`. */
  accentText: string
  /** Background of selected items and of today. */
  accentSoft: string
  danger: string
  dangerSoft: string
  warning: string
  warningSoft: string
  success: string
  /** The current-time line. */
  now: string
  backdrop: string
}

export interface CalendarScales {
  space: Record<'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl', string>
  radius: Record<'sm' | 'md' | 'lg' | 'full', string>
  fontSize: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string>
  zIndex: Record<'event' | 'now' | 'sticky' | 'stickyCorner' | 'dragging' | 'floating', number>
  /** Offered in the editor. At least 3:1 against the surface of both themes. */
  eventColors: Record<'blue' | 'teal' | 'green' | 'amber' | 'red' | 'pink' | 'purple', string>
  duration: Record<'fast' | 'normal', string>
}

export interface CalendarTheme extends CalendarScales {
  colorScheme: 'light' | 'dark'
  colors: CalendarColors
  shadow: Record<'raised' | 'floating', string>
}

declare module 'styled-components' {
  export interface DefaultTheme {
    eventCalendar: CalendarTheme
  }
}
