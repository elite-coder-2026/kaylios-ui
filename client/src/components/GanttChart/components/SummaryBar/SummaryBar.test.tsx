import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { SummaryBar } from './SummaryBar'

it('shows its place, progress and critical state', () => {
  renderWithSettings(
    <SummaryBar
      taskId="site"
      label="Site, 25% complete"
      left={10}
      width={400}
      progressWidth={100}
      isCritical
      hasConflict={false}
      isSelected
      isTabStop={false}
      canEdit
      canLink={false}
      content="Site"
    />,
  )
  const element = screen.getByRole('button', { name: 'Site, 25% complete', pressed: true })
  expect(element.style.width).toBe('400px')
  expect(element.tabIndex).toBe(-1)
  expect(element.textContent).toBe('Site')
  expect(element.querySelector<HTMLElement>('[data-progress]')?.style.width).toBe('100px')
  const bracket = element.querySelector('[data-critical="true"]')
  expect(bracket && getComputedStyle(bracket).borderBlockStartWidth).toBe('3px')
})
