import { fireEvent, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { LocalDateTime } from '../../../EventCalendar/core/zonedTime'
import { renderWithSettings } from '../renderWithSettings'
import { DatePicker } from './DatePicker'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-03-04T18:00:00Z') })
})
afterEach(() => {
  vi.useRealTimers()
})

const setup = (props: { problem?: string; showErrors?: boolean } = {}) => {
  const onChange = vi.fn<(value: LocalDateTime | null) => void>()
  const user = renderWithSettings(<DatePicker label="Start" value={{ date: '2026-03-02', minutes: 540 }} onChange={onChange} {...props} />)
  return { user, onChange }
}
const date = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Start' })
const time = () => screen.getByRole<HTMLInputElement>('textbox', { name: 'Time' })
const openButton = () => screen.getByRole('button', { name: 'Start: open calendar' })

describe('typing', () => {
  it('reports a date and time, and null in between', async () => {
    const { user, onChange } = setup()
    expect([date().value, time().value]).toEqual(['03/02/2026', '9:00 AM'])
    await user.clear(date())
    expect(onChange).toHaveBeenLastCalledWith(null)
    await user.type(date(), '3/5/2026')
    expect(onChange).toHaveBeenLastCalledWith({ date: '2026-03-05', minutes: 540 })
    await user.clear(time())
    await user.type(time(), '1:30p')
    expect(onChange).toHaveBeenLastCalledWith({ date: '2026-03-05', minutes: 810 })
  })

  it('explains bad text once the user has left the field', async () => {
    const { user } = setup()
    await user.clear(date())
    await user.type(date(), '2/30/2026')
    expect(date().getAttribute('aria-invalid')).toBe('false')
    await user.tab()
    expect(date().getAttribute('aria-invalid')).toBe('true')
    expect(document.getElementById(date().getAttribute('aria-describedby') ?? '')?.textContent).toBe('That date does not exist.')
  })

  it('shows a problem from outside', () => {
    setup({ problem: 'Too early.' })
    expect(screen.getByText('Too early.')).toBeDefined()
  })
})

describe('the month', () => {
  const focused = () => document.activeElement?.getAttribute('aria-label')

  it('is driven by the keyboard and keeps the time', async () => {
    const { user, onChange } = setup()
    await user.click(openButton())
    expect(focused()).toBe('Monday, March 2, 2026')
    expect(screen.getByRole('button', { current: 'date' }).getAttribute('aria-label')).toBe('Wednesday, March 4, 2026')
    await user.keyboard('{ArrowRight}{ArrowDown}{PageDown}')
    expect(focused()).toBe('Friday, April 10, 2026')
    await user.keyboard('{Home}{Enter}')
    expect(onChange).toHaveBeenLastCalledWith({ date: '2026-04-05', minutes: 540 })
    expect(document.activeElement).toBe(openButton())
    expect(date().value).toBe('04/05/2026')
  })

  it('closes on Escape and on a press outside', async () => {
    const { user } = setup()
    await user.click(openButton())
    await user.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).toBeNull()
    await user.click(openButton())
    fireEvent.pointerDown(document.body)
    expect(screen.queryByRole('dialog')).toBeNull()
  })
})
