import type { GanttScales } from './theme.types'

/** Tokens that are the same in the light and dark themes. */
export const scales: GanttScales = {
  space: { xxs: '0.125rem', xs: '0.25rem', sm: '0.5rem', md: '0.75rem', lg: '1rem', xl: '1.5rem' },
  radius: { sm: '4px', md: '8px', lg: '12px', full: '999px' },
  fontSize: { xs: '0.75rem', sm: '0.8125rem', md: '0.9375rem', lg: '1.125rem', xl: '1.375rem' },
  zIndex: { links: 1, bar: 2, today: 3, sticky: 4, stickyCorner: 5, dragging: 6, floating: 10 },
  duration: { fast: '120ms', normal: '180ms' },
}
