import type { CalendarScales } from './theme.types'

/** Tokens that are the same in the light and dark themes. */
export const scales: CalendarScales = {
  space: { xxs: '0.125rem', xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1.5rem' },
  radius: { sm: '4px', md: '8px', lg: '12px', full: '999px' },
  fontSize: { xs: '0.75rem', sm: '0.8125rem', md: '0.9375rem', lg: '1.125rem', xl: '1.375rem' },
  zIndex: { event: 1, now: 2, sticky: 3, stickyCorner: 4, dragging: 5, floating: 10 },
  eventColors: {
    blue: '#3b82f6',
    teal: '#0d9488',
    green: '#16a34a',
    amber: '#d97706',
    red: '#dc2626',
    pink: '#db2777',
    purple: '#8b5cf6',
  },
  duration: { fast: '120ms', normal: '180ms' },
}
