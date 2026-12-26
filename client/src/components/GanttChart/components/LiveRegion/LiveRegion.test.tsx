import { act, render, screen } from '@testing-library/react'
import { ThemeProvider } from 'styled-components'
import { expect, it } from 'vitest'
import { createAnnouncer } from '../../../EventCalendar/state/announcer'
import { lightTheme as calendarTheme } from '../../../EventCalendar/theme/lightTheme'
import { lightTheme } from '../../theme/lightTheme'
import { LiveRegion } from './LiveRegion'

it('announces messages, and changes its text for a repeated one', () => {
  const announcer = createAnnouncer()
  const { unmount } = render(
    <ThemeProvider theme={(outer) => ({ eventCalendar: calendarTheme, ...outer, gantt: lightTheme })}>
      <LiveRegion announcer={announcer} />
    </ThemeProvider>,
  )
  const region = screen.getByRole('status')
  expect(region.textContent).toBe('')
  act(() => announcer.announce('Saved'))
  expect(region.textContent).toBe('Saved')
  act(() => announcer.announce('Saved'))
  expect(region.textContent).not.toBe('Saved')
  expect(region.textContent?.trim()).toBe('Saved')
  unmount()
  announcer.announce('Nobody listens')
})
