import { expect, it } from 'vitest'
import { renderWithSettings } from '../renderWithSettings'
import { LinkHandles } from './LinkHandles'

it('has one handle for each end of a bar', () => {
  renderWithSettings(<LinkHandles />)
  expect([...document.body.querySelectorAll<HTMLElement>('[data-link]')].map(({ dataset }) => dataset.link)).toEqual(['start', 'end'])
})
