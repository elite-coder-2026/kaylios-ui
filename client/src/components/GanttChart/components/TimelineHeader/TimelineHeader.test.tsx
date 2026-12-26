import { expect, it } from 'vitest'
import { at } from '../../engine/testCalendars.ts'
import { createTimeScale, ZOOM_LEVELS } from '../../timeline/timeScale'
import type { ZoomLevel } from '../../timeline/timeScale'
import { windowAt } from '../../timeline/viewport'
import { renderWithSettings } from '../renderWithSettings'
import { TimelineHeader } from './TimelineHeader'

const cells = (row: 'major' | 'minor') => [...document.querySelectorAll<HTMLElement>(`[data-unit="${row}"]`)]
const show = (zoom: ZoomLevel, x: number) => {
  const scale = createTimeScale(zoom, at('2020-01-01T06:00:00Z'), at('2040-01-01T06:00:00Z'))
  renderWithSettings(<TimelineHeader scale={scale} window={windowAt(x, 800)} x={x} />)
}

it.each<[ZoomLevel, string, string]>([
  ['hour', 'Wednesday, January 1, 2020', '12 AM'],
  ['day', 'January 2020', 'W 1'],
  ['week', 'January 2020', 'Jan 6'],
  ['month', '2020', 'Jan'],
  ['quarter', '2020', 'Q1'],
])('has two rows at zoom %s', (zoom, major, minor) => {
  show(zoom, 0)
  const read = (row: 'major' | 'minor') => cells(row).map((cell) => (cell.textContent ?? '').replaceAll(/\s/g, ' '))
  expect(read('major')).toContain(major)
  expect(read('minor')).toContain(minor)
})

it.each(ZOOM_LEVELS)('renders only cells near the visible part at zoom %s', (zoom) => {
  show(zoom, 3000)
  expect(cells('major').length + cells('minor').length).toBeLessThan(150)
})

it('keeps the text of the first unit in view', () => {
  show('day', 200)
  // The window starts at -1024, so the visible part starts at 1224.
  const january = cells('major').find((cell) => cell.textContent === 'January 2020')
  expect(january?.style.insetInlineStart).toBe('1224px')
})
