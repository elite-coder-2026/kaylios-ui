import { act, fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { Dropdown } from './Dropdown'

const names = ['Apple', 'Apricot', 'Banana', 'New York', 'Newark']
const options = names.map((label) => ({ value: label.toLowerCase(), label }))

const setup = (initial = 'banana') => {
  const onChange = vi.fn<(value: string) => void>()
  const onOuterKey = vi.fn<(key: string) => void>()
  const Harness = () => {
    const [value, setValue] = useState(initial)
    return (
      <div onKeyDown={(event) => onOuterKey(event.key)}>
        <Dropdown
          label="Fruit"
          value={value}
          options={options}
          onChange={(next) => {
            setValue(next)
            onChange(next)
          }}
        />
      </div>
    )
  }
  const user = renderWithSettings(<Harness />)
  return { user, onChange, onOuterKey }
}
const trigger = () => screen.getByRole('combobox', { name: /^Fruit/ })
const isOpen = () => screen.queryByRole('listbox') !== null
const activeName = () => document.getElementById(trigger().getAttribute('aria-activedescendant') ?? '')?.textContent

afterEach(() => {
  vi.useRealTimers()
})

describe('Dropdown', () => {
  it('names its label and value, and marks the selected option', async () => {
    const { user } = setup()
    expect(trigger().getAttribute('aria-expanded')).toBe('false')
    await user.click(trigger())
    expect(screen.getByRole('combobox', { name: 'Fruit Banana' })).toBe(trigger())
    expect(screen.getByRole('option', { selected: true }).textContent).toBe('Banana')
    expect(trigger().getAttribute('aria-controls')).toBe(screen.getByRole('listbox').id)
  })

  it('chooses with the pointer and keeps focus on the trigger', async () => {
    const { user, onChange } = setup()
    await user.click(trigger())
    await user.click(screen.getByRole('option', { name: 'Apple' }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith('apple')
    expect(isOpen()).toBe(false)
    expect(document.activeElement).toBe(trigger())
  })

  it('moves with the keyboard, stops at the ends, and chooses with Enter', async () => {
    const { user, onChange } = setup()
    await user.tab()
    await user.keyboard('{ArrowDown}')
    expect(activeName()).toBe('Banana')
    await user.keyboard('{Home}{ArrowUp}')
    expect(activeName()).toBe('Apple')
    await user.keyboard('{End}{ArrowDown}')
    expect(activeName()).toBe('Newark')
    await user.keyboard('{PageUp}{ArrowDown}{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith('apricot')
  })

  it('chooses with Tab and moves on', async () => {
    const { user, onChange } = setup()
    await user.tab()
    await user.keyboard('{ArrowDown}{ArrowUp}')
    await user.tab()
    expect(onChange).toHaveBeenCalledExactlyOnceWith('apricot')
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Outside' }))
  })

  it('closes only itself on Escape, without a change', async () => {
    const { user, onChange, onOuterKey } = setup()
    await user.tab()
    await user.keyboard('{ArrowDown}{ArrowDown}')
    onOuterKey.mockClear()
    await user.keyboard('{Escape}')
    expect(isOpen()).toBe(false)
    expect(onOuterKey).not.toHaveBeenCalled()
    await user.keyboard('{Escape}')
    expect(onOuterKey).toHaveBeenCalledExactlyOnceWith('Escape')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes on a press outside, without a change', async () => {
    const { user, onChange } = setup()
    await user.click(trigger())
    fireEvent.pointerDown(screen.getByRole('listbox'))
    expect(isOpen()).toBe(true)
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }))
    expect(isOpen()).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('finds options by typing, with spaces, and forgets after a pause', () => {
    vi.useFakeTimers()
    setup()
    const press = (key: string) => fireEvent.keyDown(trigger(), { key })
    for (const key of ['n', 'e', 'w', ' ']) press(key)
    expect(activeName()).toBe('New York')
    act(() => vi.advanceTimersByTime(600))
    press('a')
    expect(activeName()).toBe('Apple')
    press('a')
    expect(activeName()).toBe('Apricot')
  })
})
