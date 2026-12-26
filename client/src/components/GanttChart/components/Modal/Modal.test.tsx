import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, it } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Modal } from './Modal'

const Harness = () => {
  const [open, setOpen] = useState(0)
  const close = () => setOpen(open - 1)
  return (
    <div dir="rtl">
      <button type="button" onClick={() => setOpen(1)}>
        Opener
      </button>
      {open > 0 && (
        <Modal title="First" size="large" onClose={close} footer={<button type="button">Last</button>}>
          <button type="button" onClick={() => setOpen(2)}>
            Second
          </button>
          {open > 1 && <Modal title="Nested" size="small" onClose={close} footer={<button type="button">Inner</button>} />}
        </Modal>
      )}
    </div>
  )
}
const button = (name: string) => screen.getByRole('button', { name })

it('takes focus, keeps it inside, and gives it back', async () => {
  const user = renderWithSettings(<Harness />)
  await user.click(button('Opener'))
  expect(document.activeElement).toBe(button('Second'))
  await user.tab()
  expect(document.activeElement).toBe(button('Last'))
  await user.tab()
  expect(document.activeElement).toBe(button('Close'))
  await user.tab({ shift: true })
  expect(document.activeElement).toBe(button('Last'))
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.activeElement).toBe(button('Opener'))
})

it('closes one layer at a time, and makes everything below inert', async () => {
  const user = renderWithSettings(<Harness />)
  await user.click(button('Opener'))
  await user.click(button('Second'))
  expect(screen.getByRole('dialog', { name: 'First', hidden: true }).closest('[inert]')).not.toBeNull()
  await user.keyboard('{Escape}')
  expect(screen.queryByRole('dialog', { name: 'Nested' })).toBeNull()
  expect(document.activeElement).toBe(button('Second'))
  expect(screen.getByRole('dialog', { name: 'First' })).toBeTruthy()
})

it('closes on a press outside, and follows the text direction of the page', async () => {
  const user = renderWithSettings(<Harness />)
  await user.click(button('Opener'))
  const backdrop = screen.getByRole('dialog').parentElement
  if (!backdrop) throw new Error('No backdrop')
  expect(backdrop.dir).toBe('rtl')
  fireEvent.pointerDown(screen.getByRole('dialog'))
  expect(screen.queryByRole('dialog')).not.toBeNull()
  fireEvent.pointerDown(backdrop)
  expect(screen.queryByRole('dialog')).toBeNull()
})
