import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { Tooltip } from './Tooltip'

it('stands beside its anchor', () => {
  const anchor = document.createElement('div')
  anchor.getBoundingClientRect = () => new DOMRect(50, 20, 100, 30)
  render(<Tooltip anchor={anchor}>Details</Tooltip>)
  const card = screen.getByRole('tooltip')
  expect(card.textContent).toBe('Details')
  expect(card.style.top).not.toBe('')
})
