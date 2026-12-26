import { MINUTE_MS } from './zonedTime'

export type ParsedTime = { ok: true; value: number } | { ok: false; message: string }

export interface TimeInput {
  /** Text that `parse` always reads back as the same time. */
  format: (minutes: number) => string
  parse: (text: string) => ParsedTime
}

const simplify = (text: string): string =>
  text
    .normalize('NFKC')
    .replaceAll(/[\s.]/g, '')
    .toLowerCase()

/** Reads and writes typed times, in the 12-hour or 24-hour style of a locale. */
export const createTimeInput = (locale: string | undefined): TimeInput => {
  const formatter = new Intl.DateTimeFormat(locale, {
    hour: 'numeric',
    minute: '2-digit',
    numberingSystem: 'latn',
    timeZone: 'UTC',
  })
  const periodOf = (hours: number): string =>
    simplify(
      formatter.formatToParts(new Date(hours * 60 * MINUTE_MS)).find(({ type }) => type === 'dayPeriod')
        ?.value ?? '',
    )
  const mornings = [periodOf(9), 'am', 'a'].filter((text) => text !== '')
  const evenings = [periodOf(21), 'pm', 'p'].filter((text) => text !== '')
  // Intl puts a narrow no-break space before AM and PM, which is hard to type.
  const format = (minutes: number): string =>
    formatter.format(new Date(minutes * MINUTE_MS)).replaceAll(/\s/g, ' ')
  const failure: ParsedTime = { ok: false, message: `Enter a time such as ${format(570)} or ${format(870)}.` }

  return {
    format,
    parse: (text) => {
      // Dots separate hours from minutes in some locales, so they become colons between digits.
      const match = /^(\D*?)(\d{1,2})(?:[:h]?(\d{2}))?h?(\D*)$/.exec(simplify(text.replaceAll(/(\d)\.(\d)/g, '$1:$2')))
      if (!match) return failure
      const [, before = '', hourText = '', minuteText = '0', after = ''] = match
      const period = before + after
      const isMorning = mornings.includes(period)
      const isEvening = evenings.includes(period)
      const hours = Number(hourText)
      const minutes = Number(minuteText)
      if (minutes > 59 || (period !== '' && !isMorning && !isEvening)) return failure
      if (period === '') return hours <= 23 ? { ok: true, value: hours * 60 + minutes } : failure
      if (hours < 1 || hours > 12) return failure
      return { ok: true, value: ((hours % 12) + (isEvening ? 12 : 0)) * 60 + minutes }
    },
  }
}
