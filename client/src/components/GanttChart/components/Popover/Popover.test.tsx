import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Popover } from './Popover'

const setup = () => {
  const onOuterKey = vi.fn<(key: string) => void>()
  const Harness = () => {
    const [anchor, setAnchor] = useState<HTMLElement | null>(null)
    return (
      <div onKeyDown={(event) => onOuterKey(event.key)}>
        <button type="button" onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}>
          Anchor
        </button>
        {anchor && (
          <Popover anchor={anchor} label="Details" onClose={() => setAnchor(null)}>
            <button type="button">Inside</button>
          </Popover>
        )}
      </div>
    )
  }
  return { user: renderWithSettings(<Harness />), onOuterKey }
}
const anchor = () => screen.getByRole('button', { name: 'Anchor' })
const isOpen = () => screen.queryByRole('dialog', { name: 'Details' }) !== null

it('takes focus, and gives it back on Escape without closing anything around it', async () => {
  const { user, onOuterKey } = setup()
  await user.click(anchor())
  expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Inside' }))
  await user.keyboard('{Escape}')
  expect(isOpen()).toBe(false)
  expect(document.activeElement).toBe(anchor())
  expect(onOuterKey).not.toHaveBeenCalledWith('Escape')
})

it('closes on a press outside, and when focus moves on', async () => {
  const { user } = setup()
  await user.click(anchor())
  fireEvent.pointerDown(screen.getByRole('button', { name: 'Inside' }))
  expect(isOpen()).toBe(true)
  fireEvent.pointerDown(document.body)
  expect(isOpen()).toBe(false)
  await user.click(anchor())
  await user.tab()
  expect(isOpen()).toBe(false)
})

it('closes when its anchor is pressed again', async () => {
  const { user } = setup()
  await user.click(anchor())
  await user.click(anchor())
  expect(isOpen()).toBe(false)
})
