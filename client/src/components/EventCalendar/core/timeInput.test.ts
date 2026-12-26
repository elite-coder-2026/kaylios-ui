import { describe, expect, it } from 'vitest'
import { createTimeInput } from './timeInput'

const parse = (text: string, locale = 'en-US'): number | null => {
  const result = createTimeInput(locale).parse(text)
  return result.ok ? result.value : null
}

describe('createTimeInput', () => {
  it.each([
    ['9', 540],
    ['9:30', 570],
    ['930', 570],
    ['09.30', 570],
    ['9h30', 570],
    ['9 pm', 1260],
    ['9:30p', 1290],
    ['9:30 P.M.', 1290],
    ['12 am', 0],
    ['12:15 pm', 735],
    ['21:15', 1275],
    ['0:00', 0],
    ['23:59', 1439],
  ])('reads %j', (text, minutes) => {
    expect(parse(text)).toBe(minutes)
  })

  it.each(['', 'noon', '24:00', '9:60', '13 pm', '0 am', '9:3', '9:30 xm', '12345', '-5'])('rejects %j', (text) => {
    expect(parse(text)).toBeNull()
  })

  it('explains itself in the style of the locale', () => {
    expect(createTimeInput('en-US').parse('?')).toEqual({ ok: false, message: 'Enter a time such as 9:30 AM or 2:30 PM.' })
    expect(createTimeInput('de-DE').parse('?')).toMatchObject({ message: expect.stringMatching(/^Enter a time such as 0?9:30 or 14:30\.$/) })
  })

  it.each(['en-US', 'en-GB', 'de-DE', 'fi-FI', 'fr-CA', 'es-MX', 'ko-KR', 'ja-JP', 'zh-TW', 'ar-EG', 'hi-IN', 'bg-BG'])(
    'reads back everything it writes in %s',
    (locale) => {
      const input = createTimeInput(locale)
      const failures = Array.from({ length: 96 }, (_, index) => index * 15).filter((minutes) => {
        const result = input.parse(input.format(minutes))
        return !result.ok || result.value !== minutes
      })
      expect(failures.map(input.format)).toEqual([])
    },
  )
})
