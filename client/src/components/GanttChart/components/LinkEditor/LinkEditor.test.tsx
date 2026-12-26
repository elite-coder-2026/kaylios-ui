import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { LinkEditor } from './LinkEditor'
import type { LinkEditorProps } from './LinkEditor.types'

afterEach(() => document.body.replaceChildren())
const setup = (props: Partial<LinkEditorProps> = {}) => {
  const anchor = document.createElement('div')
  document.body.append(anchor)
  const calls = { onSave: vi.fn<LinkEditorProps['onSave']>(() => null), onDelete: vi.fn(), onClose: vi.fn() }
  renderWithSettings(
    <LinkEditor anchor={anchor} fromName="Dig" toName="Pour" type="FS" lagMinutes={960} dayMinutes={480} {...calls} {...props} />,
  )
  return { user: userEvent.setup(), ...calls }
}
const lag = () => screen.getByRole('textbox', { name: 'Lag' })
const save = () => screen.getByRole('button', { name: 'Save' })

it('names the tasks and shows the type and the lag', () => {
  setup()
  expect(screen.getByRole('dialog', { name: 'Dependency' }).textContent).toContain('Dig → Pour')
  expect(screen.getByRole('combobox').textContent).toContain('Finish to start (FS)')
  expect(lag()).toHaveProperty('value', '+2d')
})

it('saves type and lag together', async () => {
  const { user, onSave, onClose } = setup()
  await user.click(screen.getByRole('combobox'))
  await user.click(screen.getByRole('option', { name: 'Start to start (SS)' }))
  await user.clear(lag())
  await user.type(lag(), '-4h{Enter}')
  expect(onSave.mock.calls).toEqual([['SS', -240]])
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('saves nothing when nothing changed', async () => {
  const { user, onSave, onClose } = setup({ lagMinutes: 0.333 })
  await user.click(save())
  expect(onSave).not.toHaveBeenCalled()
  expect(onClose).toHaveBeenCalledTimes(1)
})

it('stays open and says what is wrong', async () => {
  const { user, onSave, onClose } = setup({ onSave: () => 'These tasks are linked already.' })
  await user.clear(lag())
  await user.type(lag(), 'soon')
  await user.click(save())
  expect(screen.getByRole('alert').textContent).toMatch(/Use days, hours or minutes/)
  expect(lag().getAttribute('aria-invalid')).toBe('true')
  expect(onSave).not.toHaveBeenCalled()
  await user.clear(lag())
  expect(screen.queryByRole('alert')).toBeNull()
  await user.click(save())
  expect(screen.getByRole('alert').textContent).toBe('These tasks are linked already.')
  expect(onClose).not.toHaveBeenCalled()
})

it('deletes, and closes with Escape', async () => {
  const { user, onDelete, onClose } = setup()
  await user.click(screen.getByRole('button', { name: 'Delete' }))
  expect(onDelete).toHaveBeenCalledTimes(1)
  await user.keyboard('{Escape}')
  expect(onClose).toHaveBeenCalled()
})
