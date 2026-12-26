import { screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Milestone } from './Milestone'

it('has its centre at the date, and shows its states', () => {
  renderWithSettings(
    <Milestone
      taskId="ready"
      label="Ready, milestone"
      left={100}
      width={0}
      progressWidth={0}
      isCritical
      hasConflict
      isSelected={false}
      isTabStop
      canEdit
      canLink
      content="Ready"
      isComplete={false}
    />,
  )
  const element = screen.getByRole('button', { name: 'Ready, milestone' })
  expect(element.style.insetInlineStart).toBe('90px')
  expect(getComputedStyle(element).width).toBe('20px')
  expect(element.querySelector('[data-critical="true"]')).not.toBeNull()
  expect(element.textContent).toBe('⚠ Ready')
})
