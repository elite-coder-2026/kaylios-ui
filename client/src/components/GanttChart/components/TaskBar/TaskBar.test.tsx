import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { BarProps } from '../../timeline/barParts'
import { renderWithSettings } from '../renderWithSettings'
import { TaskBar } from './TaskBar'

const bar: BarProps = {
  taskId: 'dig',
  label: 'Dig, half done',
  left: 40,
  width: 200,
  progressWidth: 100,
  isCritical: false,
  hasConflict: false,
  isSelected: false,
  isTabStop: true,
  canEdit: true,
  canLink: true,
  content: 'Dig',
}
const track = () => screen.getByRole('button', { name: 'Dig, half done' }).querySelector('[data-critical]')

it('shows its place, progress and name', () => {
  renderWithSettings(<TaskBar {...bar} />)
  const element = screen.getByRole('button', { name: 'Dig, half done' })
  expect(element.style.width).toBe('200px')
  expect(element.style.insetInlineStart).toBe('40px')
  expect(element.querySelector<HTMLElement>('[data-progress]')?.style.width).toBe('100px')
  expect(element.getAttribute('aria-pressed')).toBe('false')
  expect(element.tabIndex).toBe(0)
  expect(element.textContent).toBe('Dig')
})

it('shows critical work with a pattern, and conflicts with a sign', () => {
  renderWithSettings(<TaskBar {...bar} isCritical hasConflict isTabStop={false} />)
  const element = track()
  if (!element) throw new Error('No track')
  expect(element.getAttribute('data-critical')).toBe('true')
  expect(getComputedStyle(element).borderTopWidth).toBe('2px')
  expect(getComputedStyle(element).backgroundImage).toMatch('repeating-linear-gradient')
  expect(screen.getByText('⚠')).toBeDefined()
})
