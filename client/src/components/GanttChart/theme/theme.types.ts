import 'styled-components'

export interface GanttColors {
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
  /** Background of selected rows. */
  accentSoft: string
  danger: string
  dangerSoft: string
  warning: string
  warningSoft: string
  /** Shading behind time when nobody works. */
  nonWorking: string
  bar: string
  barProgress: string
  barBorder: string
  criticalBar: string
  criticalProgress: string
  criticalBorder: string
  summary: string
  milestone: string
  baseline: string
  link: string
  today: string
  backdrop: string
}

export interface GanttScales {
  space: Record<'xxs' | 'xs' | 'sm' | 'md' | 'lg' | 'xl', string>
  radius: Record<'sm' | 'md' | 'lg' | 'full', string>
  fontSize: Record<'xs' | 'sm' | 'md' | 'lg' | 'xl', string>
  zIndex: Record<'links' | 'bar' | 'today' | 'sticky' | 'stickyCorner' | 'dragging' | 'floating', number>
  duration: Record<'fast' | 'normal', string>
}

export interface GanttTheme extends GanttScales {
  colorScheme: 'light' | 'dark'
  colors: GanttColors
  shadow: Record<'raised' | 'floating', string>
}

declare module 'styled-components' {
  export interface DefaultTheme {
    /** Optional, because an application may use other components without a chart. */
    gantt?: GanttTheme
  }
}
