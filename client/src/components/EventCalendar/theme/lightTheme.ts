import { scales } from './scales'
import type { CalendarTheme } from './theme.types'

export const lightTheme: CalendarTheme = {
  ...scales,
  colorScheme: 'light',
  colors: {
    surface: '#ffffff',
    surfaceMuted: '#f4f5f7',
    surfaceHover: '#eceef2',
    text: '#1b1f27',
    textMuted: '#5a6271',
    border: '#d5d9e0',
    borderStrong: '#7a8393',
    accent: '#2457d6',
    accentText: '#ffffff',
    accentSoft: '#e3ebff',
    danger: '#b3211b',
    dangerSoft: '#fdeceb',
    warning: '#8a4b00',
    warningSoft: '#fff1dc',
    success: '#17693a',
    now: '#d02a22',
    backdrop: 'rgb(15 23 42 / 50%)',
  },
  shadow: {
    raised: '0 1px 3px rgb(15 23 42 / 14%)',
    floating: '0 8px 28px rgb(15 23 42 / 18%)',
  },
}
