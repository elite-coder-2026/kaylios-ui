import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { createFormats } from '../state/formats'
import { FormatsContext } from '../state/ganttContext'

/** Renders a part of the chart in US English and Chicago time. */
export const renderWithSettings = (content: ReactNode) => {
  render(
    <FormatsContext value={createFormats('en-US', 'America/Chicago')}>
      {content}
      <button type="button">Outside</button>
    </FormatsContext>,
  )
  return userEvent.setup()
}
