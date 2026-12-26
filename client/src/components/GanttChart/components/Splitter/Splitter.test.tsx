import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Splitter } from './Splitter'

const Panes = ({ dir }: { dir: 'ltr' | 'rtl' }) => {
  const [value, setValue] = useState(45)
  return (
    <div style={{ direction: dir }}>
      <Splitter value={value} onChange={setValue} />
    </div>
  )
}
const handle = () => screen.getByRole('separator', { name: 'Width of the task list' })
const value = () => handle().getAttribute('aria-valuenow')

it.each([
  ['ltr', 'ArrowRight', 'ArrowLeft'],
  ['rtl', 'ArrowLeft', 'ArrowRight'],
] as const)('moves with the keyboard in %s, within limits', async (dir, wider, narrower) => {
  const user = renderWithSettings(<Panes dir={dir} />)
  await user.tab()
  await user.keyboard(`{${wider}}{${wider}}{${narrower}}`)
  expect(value()).toBe('50')
  await user.keyboard(`{End}{${wider}}`)
  expect(value()).toBe('85')
  await user.keyboard(`{Home}{${narrower}}`)
  expect(value()).toBe('15')
})

it.each([
  ['ltr', '30'],
  ['rtl', '70'],
] as const)('follows the pointer in %s, but only during a drag', (dir, expected) => {
  renderWithSettings(<Panes dir={dir} />)
  const element = handle()
  let isCaptured = false
  element.setPointerCapture = () => {
    isCaptured = true
  }
  element.hasPointerCapture = () => isCaptured
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 0, 1000, 500))
  fireEvent.pointerMove(element, { clientX: 400 })
  expect(value()).toBe('45')
  fireEvent.pointerDown(element, { button: 0 })
  fireEvent.pointerMove(element, { clientX: 400 })
  expect(value()).toBe(expected)
})
