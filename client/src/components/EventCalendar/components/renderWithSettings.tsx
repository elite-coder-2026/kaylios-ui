import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { ThemeProvider } from 'styled-components'
import { createEventFormats } from '../core/formats'
import { selectFirstWeekday } from '../state/selectors'
import { createLocaleSettings, SettingsContext } from '../state/settings'
import { lightTheme } from '../theme/lightTheme'

interface Options {
  locale?: string
  today?: string
}

/** Renders a part of the calendar on its own, for tests. */
export const renderWithSettings = (children: ReactNode, { locale = 'en-US', today = '2026-01-15' }: Options = {}) => {
  const localeSettings = createLocaleSettings(locale)
  const settings = {
    ...localeSettings,
    timeZone: 'America/Chicago',
    eventFormats: createEventFormats(localeSettings.locale, 'America/Chicago'),
    weekStartsOn: selectFirstWeekday(localeSettings.dates, undefined),
    today,
  }
  render(
    <ThemeProvider theme={{ eventCalendar: lightTheme }}>
      <SettingsContext value={settings}>
        {children}
        <button type="button">Outside</button>
      </SettingsContext>
    </ThemeProvider>,
  )
  return userEvent.setup()
}
