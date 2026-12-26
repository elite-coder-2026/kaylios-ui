import { expect, it } from 'vitest'
import { findTypeaheadMatch } from './typeahead'

const labels = ['Month', 'Monday', 'Week', 'Émile', 'Wednesday']

it.each([
  ['the next match after the active one', 'm', 0, 1],
  ['the first match again after the last', 'm', 1, 0],
  ['the active option while it still matches', 'mon', 1, 1],
  ['a later option once the active one stops matching', 'mond', 0, 1],
  ['the next match for a repeated letter', 'ww', 2, 4],
  ['letters without their accents', 'emi', 0, 3],
  ['from the start when nothing is active', 'm', -1, 0],
  ['nothing', 'x', 0, null],
])('finds %s', (_name, typed, active, expected) => {
  expect(findTypeaheadMatch(labels, typed, active)).toBe(expected)
})
