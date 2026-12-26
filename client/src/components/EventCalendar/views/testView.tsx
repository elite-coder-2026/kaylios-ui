import { act, render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createRef } from 'react'
import { CHICAGO } from '../core/testEvents'
import { EventCalendar } from '../EventCalendar'
import type { EventCalendarHandle, EventCalendarProps } from '../EventCalendar.types'

/** Renders the whole calendar for the tests of one view. */
export const renderCalendar = (props: Partial<EventCalendarProps>) => {
  const ref = createRef<EventCalendarHandle>()
  const element = (changes: Partial<EventCalendarProps>) => (
    <EventCalendar events={[]} locale="en-US" timeZone={CHICAGO} ref={ref} {...props} {...changes} />
  )
  const { rerender, unmount } = render(element({}))
  return {
    user: userEvent.setup(),
    unmount,
    update: (changes: Partial<EventCalendarProps>) => rerender(element(changes)),
    withHandle: (action: (handle: EventCalendarHandle) => void) => {
      const { current } = ref
      if (!current) throw new Error('No handle')
      act(() => action(current))
    },
  }
}

export const cell = (key: string): HTMLElement => {
  const element = document.querySelector<HTMLElement>(`[data-cell="${key}"]`)
  if (!element) throw new Error(`No cell ${key}`)
  return element
}

/** The cell in focus, or the text of whatever else is. */
export const focused = (): string | undefined => {
  const { activeElement } = document
  if (!(activeElement instanceof HTMLElement)) return undefined
  return activeElement.dataset.cell ?? activeElement.textContent ?? undefined
}

export const tabStops = (): string[] =>
  [...document.querySelectorAll<HTMLElement>('[role="grid"] [tabindex="0"]')].map(
    (element) => element.dataset.cell ?? element.textContent ?? '',
  )
