import { scales } from './scales'
import type { CalendarTheme } from './theme.types'

export const darkTheme: CalendarTheme = {
  ...scales,
  colorScheme: 'dark',
  colors: {
    surface: '#1a1d24',
    surfaceMuted: '#232730',
    surfaceHover: '#2d323d',
    text: '#eceef2',
    textMuted: '#a5adbb',
    border: '#383e4a',
    borderStrong: '#7f8898',
    accent: '#8db0ff',
    accentText: '#101828',
    accentSoft: '#293a63',
    danger: '#ff9d96',
    dangerSoft: '#45211f',
    warning: '#f5bd6b',
    warningSoft: '#43300f',
    success: '#7fd6a0',
    now: '#ff7a70',
    backdrop: 'rgb(0 0 0 / 65%)',
  },
  shadow: {
    raised: '0 1px 3px rgb(0 0 0 / 45%)',
    floating: '0 8px 28px rgb(0 0 0 / 55%)',
  },
}
