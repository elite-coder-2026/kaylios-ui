import { expect, it } from 'vitest'
import { stepDate } from './navigation'

it.each([
  ['month', '2026-01-31', 1, '2026-02-28'],
  ['agenda', '2026-01-15', -1, '2025-12-15'],
  ['week', '2026-12-28', 1, '2027-01-04'],
  ['day', '2026-03-01', -1, '2026-02-28'],
  ['resource', '2026-12-31', 1, '2027-01-01'],
] as const)('steps %s view from %s', (view, date, direction, expected) => {
  expect(stepDate(view, date, direction)).toBe(expected)
})
