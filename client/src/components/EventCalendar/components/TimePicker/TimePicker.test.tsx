import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { TimePicker } from './TimePicker'

const setup = (locale?: string) => {
  const onChange = vi.fn<(minutes: number) => void>()
  const onSubmit = vi.fn<() => void>()
  const Harness = () => {
    const [value, setValue] = useState(550)
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault()
          onSubmit()
        }}
      >
        <TimePicker
          label="From"
          value={value}
          stepMinutes={30}
          onChange={(next) => {
            setValue(next)
            onChange(next)
          }}
        />
      </form>
    )
  }
  return { user: renderWithSettings(<Harness />, { locale }), onChange, onSubmit }
}
const input = () => screen.getByRole<HTMLInputElement>('combobox', { name: 'From' })
const isOpen = () => screen.queryByRole('listbox') !== null
const activeName = () => document.getElementById(input().getAttribute('aria-activedescendant') ?? '')?.textContent

describe('TimePicker', () => {
  it('shows the time in the style of the locale', () => {
    setup('de-DE')
    expect(input().value).toMatch(/^0?9:10$/)
  })

  it('accepts a typed time that is not a suggestion', async () => {
    const { user, onChange, onSubmit } = setup()
    await user.clear(input())
    await user.type(input(), '2:47 pm{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith(887)
    expect(input().value).toBe('2:47 PM')
    expect(isOpen()).toBe(false)
    expect(onSubmit).not.toHaveBeenCalled()
  })

  it('starts at the nearest suggestion and chooses with Enter', async () => {
    const { user, onChange } = setup()
    await user.tab()
    await user.keyboard('{ArrowDown}')
    expect(activeName()).toBe('9:00 AM')
    await user.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith(570)
  })

  it('offers every suggestion once, and chooses with the pointer', async () => {
    const { user, onChange } = setup()
    await user.click(input())
    expect(screen.getAllByRole('option')).toHaveLength(48)
    await user.click(screen.getByRole('option', { name: '11:30 PM' }))
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1410)
    expect(document.activeElement).toBe(input())
  })

  it('explains text it cannot read, and commits on blur', async () => {
    const { user, onChange } = setup()
    await user.clear(input())
    await user.type(input(), 'later')
    await user.tab()
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(screen.getByText('Enter a time such as 9:30 AM or 2:30 PM.')).toBeTruthy()
    await user.clear(input())
    await user.type(input(), '10')
    await user.tab()
    expect(onChange).toHaveBeenCalledExactlyOnceWith(600)
    expect(input().getAttribute('aria-invalid')).toBe('false')
  })

  it('restores the time on Escape', async () => {
    const { user, onChange } = setup()
    await user.clear(input())
    await user.type(input(), '11{Escape}')
    expect(input().value).toBe('9:10 AM')
    expect(isOpen()).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
  })

  it('closes on a press outside', async () => {
    const { user } = setup()
    await user.click(input())
    fireEvent.pointerDown(document.body)
    expect(isOpen()).toBe(false)
  })
})
