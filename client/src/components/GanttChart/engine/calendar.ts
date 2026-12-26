import { DAY_MS, parseDay, weekdayOf } from './instant.ts'
import type { DayNumber, EpochMs } from './instant.ts'
import type { WorkCalendar, WorkInterval, Weekday } from './types.ts'
import { createZone, isValidTimeZone } from './zone.ts'

/** Dates outside these years are refused, so that no search for working time can run on for long. */
export const FIRST_YEAR = 1900
export const LAST_YEAR = 2199

const BLOCK_DAYS = 64
const FIRST_INSTANT = Date.UTC(FIRST_YEAR, 0, 1)
const LAST_INSTANT = Date.UTC(LAST_YEAR + 1, 0, 1)
const blockOf = (day: DayNumber): number => Math.floor(day / BLOCK_DAYS)
const dayOf = (instant: EpochMs): DayNumber => Math.floor(instant / DAY_MS)
const FIRST_BLOCK = blockOf(dayOf(FIRST_INSTANT)) - 1
const LAST_BLOCK = blockOf(dayOf(LAST_INSTANT)) + 1

/** The nearest instant that dates can be calculated for. */
export const toSupportedInstant = (instant: EpochMs): EpochMs => Math.min(Math.max(instant, FIRST_INSTANT), LAST_INSTANT - 1)

/** False for NaN too. */
export const isSupportedInstant = (instant: EpochMs): boolean => instant >= FIRST_INSTANT && instant < LAST_INSTANT

const WEEKDAYS: readonly Weekday[] = [1, 2, 3, 4, 5, 6, 7]
const WEEKDAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

/** Which side of a break a position between two working intervals belongs to. */
export type BreakSide = 'close' | 'open'

export interface CompiledCalendar {
  timeZone: string
  /** Working minutes of the longest day in the normal week. "1 day" means this much. */
  standardDayMinutes: number
  /** Working milliseconds up to an instant, counted from an arbitrary but fixed origin. */
  positionOf: (instant: EpochMs) => number
  /** The opposite of `positionOf`. A break has one position but two edges, so `side` picks one. */
  instantAt: (position: number, side: BreakSide) => EpochMs
  /**
   * The working time that touches a span, in order and uncut. Intervals without a break between them
   * count as one. The parts of the span outside the supported years are left out.
   */
  workingSpans: (from: EpochMs, to: EpochMs) => TimeSpan[]
}

export interface TimeSpan {
  from: EpochMs
  to: EpochMs
}

export type CalendarResult = { ok: true; calendar: CompiledCalendar } | { ok: false; problems: string[] }

interface MinuteRange {
  start: number
  end: number
}

const parseTime = (text: string): number | null => {
  if (text === '24:00') return 1440
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(text)
  return match ? Number(match[1]) * 60 + Number(match[2]) : null
}

const parseIntervals = (intervals: readonly WorkInterval[], where: string, problems: string[]): MinuteRange[] => {
  const ranges: MinuteRange[] = []
  for (const { start: startText, end: endText } of intervals) {
    const start = parseTime(startText)
    const end = parseTime(endText)
    if (start === null || end === null) {
      problems.push(`${where}: "${startText}" to "${endText}" is not a pair of HH:mm times.`)
    } else if (end <= start) {
      problems.push(`${where}: ${startText} to ${endText} does not end after it starts. Split a shift that passes midnight in two.`)
    } else {
      ranges.push({ start, end })
    }
  }
  ranges.sort((a, b) => a.start - b.start)
  if (ranges.some(({ start }, index) => start < (ranges[index - 1]?.end ?? 0))) {
    problems.push(`${where}: working intervals overlap.`)
  }
  return ranges
}

const lengthOf = (ranges: readonly MinuteRange[]): number =>
  ranges.reduce((total, { start, end }) => total + end - start, 0)

/** A run of days. Position `n` of each list describes the block's nth working interval. */
interface Block {
  /** The start of the block's first day. */
  opens: EpochMs
  starts: number[]
  /** The position at the start and the end of each interval. */
  from: number[]
  to: number[]
  /** The position at the start and the end of the block. */
  base: number
  total: number
}

/** The first index from `low` up to `high` that passes, or `high`. Passing must not stop once it starts. */
const firstIndex = (low: number, high: number, passes: (index: number) => boolean): number => {
  let from = low
  let to = high
  while (from < to) {
    const middle = Math.floor((from + to) / 2)
    if (passes(middle)) to = middle
    else from = middle + 1
  }
  return from
}

const outOfRange = (): RangeError =>
  new RangeError(`Working time can only be calculated from ${FIRST_YEAR} to ${LAST_YEAR}.`)

/**
 * Checks a calendar and prepares it for fast lookups. Working time is laid out as one continuous
 * line, so that adding, subtracting and measuring are lookups however long the span is. Days are
 * worked out in blocks, when they are first needed.
 */
export const compileCalendar = ({ timeZone, week, exceptions }: WorkCalendar): CalendarResult => {
  const problems: string[] = []
  if (!isValidTimeZone(timeZone)) problems.push(`"${timeZone}" is not a known time zone.`)

  const weekRanges = WEEKDAYS.map((weekday) =>
    parseIntervals(week[weekday], WEEKDAY_NAMES[weekday - 1] ?? '', problems),
  )
  const exceptionRanges = new Map<DayNumber, MinuteRange[]>()
  for (const { date, intervals } of exceptions) {
    const day = parseDay(date)
    if (day === null) problems.push(`Exception "${date}" is not a YYYY-MM-DD date.`)
    else if (exceptionRanges.has(day)) problems.push(`There is more than one exception for ${date}.`)
    else exceptionRanges.set(day, parseIntervals(intervals, `Exception ${date}`, problems))
  }
  const standardDayMinutes = Math.max(...weekRanges.map(lengthOf))
  if (problems.length === 0 && standardDayMinutes === 0) problems.push('The week has no working time.')
  if (problems.length > 0) return { ok: false, problems }

  const zone = createZone(timeZone)

  const buildBlock = (index: number): Block => {
    if (index < FIRST_BLOCK || index > LAST_BLOCK) throw outOfRange()
    const firstDay = index * BLOCK_DAYS
    const block: Block = { opens: zone.toInstant(firstDay, 0), starts: [], from: [], to: [], base: 0, total: 0 }
    for (let day = firstDay; day < firstDay + BLOCK_DAYS; day += 1) {
      for (const range of exceptionRanges.get(day) ?? weekRanges[weekdayOf(day) - 1] ?? []) {
        const start = zone.toInstant(day, range.start)
        const length = zone.toInstant(day, range.end) - start
        // Nothing is left of an interval that lies inside a skipped hour.
        if (length <= 0) continue
        block.starts.push(start)
        block.from.push(block.total)
        block.total += length
        block.to.push(block.total)
      }
    }
    return block
  }

  // Blocks next to each other, each starting at the position where the one before it ends.
  const blocks = new Map<number, Block>()
  let first = 0
  let last = -1
  const addBlock = (index: number): Block => {
    const block = buildBlock(index)
    if (blocks.size === 0) {
      first = index
      last = index
    } else if (index > last) {
      const previous = blocks.get(last)
      block.base = previous ? previous.base + previous.total : 0
      last = index
    } else {
      block.base = (blocks.get(first)?.base ?? 0) - block.total
      first = index
    }
    blocks.set(index, block)
    return block
  }
  const blockAt = (index: number): Block => {
    const known = blocks.get(index)
    if (known) return known
    let block = blocks.size === 0 ? addBlock(index) : null
    while (last < index) block = addBlock(last + 1)
    while (first > index) block = addBlock(first - 1)
    return block ?? addBlock(index)
  }

  const blockIndexOf = (instant: EpochMs): number => {
    // No zone is a full day away from UTC, so the local date is at most one day later.
    let index = blockOf(dayOf(instant) + 1)
    while (blockAt(index).opens > instant) index -= 1
    return index
  }

  const positionOf = (instant: EpochMs): number => {
    if (!isSupportedInstant(instant)) throw outOfRange()
    const { starts, from, to, base } = blockAt(blockIndexOf(instant))
    const interval = firstIndex(0, starts.length, (at) => (starts[at] ?? 0) > instant) - 1
    if (interval < 0) return base
    return base + Math.min((from[interval] ?? 0) + instant - (starts[interval] ?? 0), to[interval] ?? 0)
  }

  const instantAt = (position: number, side: BreakSide): EpochMs => {
    if (!Number.isFinite(position)) throw outOfRange()
    if (blocks.size === 0) blockAt(0)
    const isReached = (end: number): boolean => (side === 'close' ? end >= position : end > position)
    const endOf = (index: number): number => {
      const { base, total } = blockAt(index)
      return base + total
    }
    while (!isReached(endOf(last))) blockAt(last + 1)
    while (isReached(blockAt(first).base)) blockAt(first - 1)
    const { starts, from, to, base } = blockAt(firstIndex(first, last, (index) => isReached(endOf(index))))
    const interval = firstIndex(0, starts.length - 1, (at) => isReached(base + (to[at] ?? 0)))
    return (starts[interval] ?? 0) + position - base - (from[interval] ?? 0)
  }

  const workingSpans = (from: EpochMs, to: EpochMs): TimeSpan[] => {
    const start = Math.max(from, FIRST_INSTANT)
    const end = Math.min(to, LAST_INSTANT)
    const spans: TimeSpan[] = []
    if (!(start < end)) return spans
    for (let index = blockIndexOf(start); index <= LAST_BLOCK && blockAt(index).opens < end; index += 1) {
      const block = blockAt(index)
      for (const [at, opens] of block.starts.entries()) {
        const closes = opens + (block.to[at] ?? 0) - (block.from[at] ?? 0)
        if (closes <= start || opens >= end) continue
        const previous = spans.at(-1)
        if (previous?.to === opens) previous.to = closes
        else spans.push({ from: opens, to: closes })
      }
    }
    return spans
  }

  return { ok: true, calendar: { timeZone, standardDayMinutes, positionOf, instantAt, workingSpans } }
}
