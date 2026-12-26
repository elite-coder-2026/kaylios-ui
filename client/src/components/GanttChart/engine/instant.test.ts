import { describe, expect, it } from 'vitest'
import { parseDay, parseInstant, toIsoInstant, weekdayOf } from './instant.ts'

describe('parseInstant', () => {
  it('reads UTC and explicit offsets', () => {
    expect(parseInstant('2026-03-02T15:00:00Z')).toBe(Date.UTC(2026, 2, 2, 15))
    expect(parseInstant('2026-03-02T09:00-06:00')).toBe(Date.UTC(2026, 2, 2, 15))
  })

  it.each(['2026-03-02T15:00:00', '2026-03-02', '2026-02-30T10:00:00Z', '2026-03-02T25:00:00Z', 'soon', ''])(
    'refuses "%s"',
    (text) => expect(parseInstant(text)).toBeNull(),
  )

  it('is undone by toIsoInstant', () => {
    expect(toIsoInstant(parseInstant('2026-03-02T15:00:00.000Z') ?? 0)).toBe('2026-03-02T15:00:00.000Z')
  })
})

describe('days', () => {
  it('knows the weekday before and after 1970', () => {
    expect(weekdayOf(parseDay('2026-03-02') ?? 0)).toBe(1)
    expect(weekdayOf(parseDay('2026-03-08') ?? 0)).toBe(7)
    expect(weekdayOf(parseDay('1969-12-31') ?? 0)).toBe(3)
    expect(weekdayOf(parseDay('1900-01-01') ?? 0)).toBe(1)
  })

  it('refuses dates that do not exist', () => {
    expect(parseDay('2025-02-29')).toBeNull()
    expect(parseDay('2024-02-29')).not.toBeNull()
  })
})
