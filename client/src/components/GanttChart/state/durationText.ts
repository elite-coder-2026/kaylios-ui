export type ParsedText<T> = { ok: true; value: T } | { ok: false; message: string }

const PART = /(\d+(?:\.\d+)?)\s*(m|min|h|d)(?![a-z])/gi

const minutesIn = (unit: string, dayMinutes: number): number => {
  const letter = unit.toLowerCase()
  return letter === 'd' ? dayMinutes : letter === 'h' ? 60 : 1
}

const round = (minutes: number): number => Math.round(minutes * 100) / 100

/** Reads `2d`, `4h`, `90m` or `1d 4h`. A plain number means days. One day is a standard working day. */
export const parseDuration = (text: string, dayMinutes: number): ParsedText<number> => {
  const trimmed = text.trim()
  const plain = /^\d+(?:\.\d+)?$/.test(trimmed) ? Number(trimmed) * dayMinutes : null
  const isMadeOfParts = trimmed !== '' && trimmed.replaceAll(PART, '').trim() === ''
  if (plain === null && !isMadeOfParts) return { ok: false, message: 'Use days, hours or minutes, such as 2d, 4h or 1d 4h.' }
  const total =
    plain ?? [...trimmed.matchAll(PART)].reduce((sum, [, amount, unit = '']) => sum + Number(amount) * minutesIn(unit, dayMinutes), 0)
  const minutes = round(total)
  return minutes > 0 ? { ok: true, value: minutes } : { ok: false, message: 'The duration must be more than 0.' }
}

const ZERO = /^0+(?:\.0+)?\s*(?:m|min|h|d)?$/i

/** Like `parseDuration`, but may be zero, empty or negative, such as `-1d`. */
export const parseSignedDuration = (text: string, dayMinutes: number): ParsedText<number> => {
  const [, sign = '', size = ''] = /^([+\-−]?)\s*(.*)$/.exec(text.trim()) ?? []
  if ((sign === '' && size === '') || ZERO.test(size)) return { ok: true, value: 0 }
  const parsed = parseDuration(size, dayMinutes)
  return parsed.ok && sign !== '' && sign !== '+' ? { ok: true, value: -parsed.value } : parsed
}

/** Such as `1d 4h`. Zero is `0d`. */
export const formatDuration = (minutes: number, dayMinutes: number): string => {
  const days = Math.floor(minutes / dayMinutes)
  const rest = minutes - days * dayMinutes
  const hours = Math.floor(rest / 60)
  const parts = [
    [days, 'd'],
    [hours, 'h'],
    [round(rest - hours * 60), 'm'],
  ].filter(([amount]) => amount !== 0)
  return parts.length === 0 ? '0d' : parts.map(([amount, unit]) => `${amount}${unit}`).join(' ')
}

/** One amount in the largest unit that fits, with its sign, such as `+2d` or `-90m`. */
export const formatLag = (minutes: number, dayMinutes: number): string => {
  if (minutes === 0) return ''
  const size = Math.abs(minutes)
  const [amount, unit] =
    size % dayMinutes === 0 ? [size / dayMinutes, 'd'] : size % 60 === 0 ? [size / 60, 'h'] : [round(size), 'm']
  return `${minutes < 0 ? '-' : '+'}${amount}${unit}`
}

export const parseLag = (sign: string, amount: string, unit: string, dayMinutes: number): number =>
  round((sign === '+' ? 1 : -1) * Number(amount) * minutesIn(unit, dayMinutes))
