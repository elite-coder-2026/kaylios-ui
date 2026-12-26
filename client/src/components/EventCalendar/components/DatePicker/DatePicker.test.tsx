import { fireEvent, screen } from '@testing-library/react'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { DatePicker } from './DatePicker'

const setup = (locale = 'en-US', direction: 'ltr' | 'rtl' = 'ltr') => {
  const onChange = vi.fn<(date: string) => void>()
  const onOuterKey = vi.fn<(key: string) => void>()
  const Harness = () => {
    const [value, setValue] = useState('2026-01-10')
    return (
      <div onKeyDown={(event) => onOuterKey(event.key)}>
        <style>{`* { direction: ${direction} }`}</style>
        <DatePicker
          label="Start"
          value={value}
          onChange={(next) => {
            setValue(next)
            onChange(next)
          }}
        />
        <button type="button" onClick={() => setValue('2026-05-05')}>
          Change
        </button>
      </div>
    )
  }
  const user = renderWithSettings(<Harness />, { locale })
  return { user, onChange, onOuterKey }
}
const input = () => screen.getByLabelText<HTMLInputElement>('Start')
const opener = () => screen.getByRole('button', { name: 'Start: open calendar' })
const focused = () => (document.activeElement instanceof HTMLElement ? document.activeElement.dataset.date : undefined)

describe('typing', () => {
  it('commits on Enter and on blur, and shows the locale format', async () => {
    const { user, onChange } = setup()
    expect(input().value).toBe('01/10/2026')
    await user.clear(input())
    await user.type(input(), '2/3/2026{Enter}')
    expect(onChange).toHaveBeenLastCalledWith('2026-02-03')
    await user.clear(input())
    await user.type(input(), '2026-04-05')
    await user.tab()
    expect(onChange).toHaveBeenLastCalledWith('2026-04-05')
    expect(input().value).toBe('04/05/2026')
    expect(onChange).toHaveBeenCalledTimes(2)
  })

  it('explains a date that does not exist and keeps the text', async () => {
    const { user, onChange } = setup()
    await user.clear(input())
    await user.type(input(), '02/30/2026{Enter}')
    expect(input().value).toBe('02/30/2026')
    expect(input().getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(input().getAttribute('aria-describedby') ?? '')?.textContent).toBe('That date does not exist.')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('drops unfinished text when the value changes from outside', async () => {
    const { user } = setup()
    await user.clear(input())
    await user.type(input(), 'nonsense')
    await user.click(screen.getByRole('button', { name: 'Change' }))
    expect(input().value).toBe('05/05/2026')
    expect(input().getAttribute('aria-invalid')).toBe('false')
  })
})

describe('calendar', () => {
  it('opens on the value, with one tab stop, and marks today', async () => {
    const { user } = setup()
    await user.click(opener())
    expect(focused()).toBe('2026-01-10')
    expect(document.querySelectorAll('[data-date][tabindex="0"]')).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Thursday, January 15, 2026' }).getAttribute('aria-current')).toBe('date')
    expect(screen.getByRole('gridcell', { selected: true }).textContent).toBe('10')
  })

  it('moves by day, week, month and year, across months', async () => {
    const { user, onChange } = setup()
    await user.click(opener())
    const after = async (keys: string) => {
      await user.keyboard(keys)
      return focused()
    }
    expect(await after('{ArrowRight}')).toBe('2026-01-11')
    expect(await after('{ArrowUp}{ArrowUp}')).toBe('2025-12-28')
    expect(await after('{End}')).toBe('2026-01-03')
    expect(await after('{Home}')).toBe('2025-12-28')
    expect(await after('{PageDown}')).toBe('2026-01-28')
    expect(await after('{Shift>}{PageUp}{/Shift}')).toBe('2025-01-28')
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith('2025-01-28')
    expect(document.activeElement).toBe(opener())
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('reverses left and right in right-to-left layouts', async () => {
    const { user } = setup('ar', 'rtl')
    await user.click(opener())
    await user.keyboard('{ArrowLeft}')
    expect(focused()).toBe('2026-01-11')
  })

  it('starts weeks on the day of the locale', async () => {
    const { user } = setup('en-GB')
    await user.click(opener())
    expect(screen.getAllByRole('columnheader')[0]?.textContent).toBe('Mon')
  })

  it('changes month with its buttons and stays open', async () => {
    const { user } = setup()
    await user.click(opener())
    await user.click(screen.getByRole('button', { name: 'Next month' }))
    expect(screen.getByText('February 2026')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Tuesday, February 3, 2026' }))
    expect(input().value).toBe('02/03/2026')
  })

  it('closes only itself on Escape and returns focus', async () => {
    const { user, onOuterKey } = setup()
    await user.click(opener())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(opener())
    expect(onOuterKey).not.toHaveBeenCalledWith('Escape')
  })

  it('closes when pressed outside or when focus leaves', async () => {
    const { user } = setup()
    await user.click(opener())
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(opener())
    await user.tab()
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
