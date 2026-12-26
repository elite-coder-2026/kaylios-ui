import {describe, expect, it} from 'vitest'
import type {Attendee} from '../EventCalendar.types'
import {conflictsWith, findConflicts} from './conflicts'
import type {Booking} from './conflicts'
import {createRandom} from './testRandom'

const person = (id: string): Attendee => ({id, name: id, status: 'accepted'})
const book = (key: string, start: number, end: number, rooms: string[] = ['room'], people: string[] = []): Booking => ({
    key,
    start,
    end,
    resourceIds: rooms,
    attendees: people.map(person),
})
/** Each booking with the keys that conflict with it. */
const summary = (bookings: readonly Booking[]): Record<string, string[]> =>
    Object.fromEntries(
        [...findConflicts(bookings)].map(([key, conflicts]) => [key, conflicts.map(({booking}) => booking.key)]),
    )

describe('findConflicts', () => {
    it.each<[string, [number, number], [number, number], boolean]>([
        ['disjoint', [1, 2], [3, 4], false],
        ['touching', [1, 2], [2, 3], false],
        ['nested', [1, 5], [2, 3], true],
        ['identical', [1, 2], [1, 2], true],
    ])('%s events in one room', (_name, a, b, expected) => {
        expect(summary([book('a', ...a), book('b', ...b)])).toEqual(expected ? {a: ['b'], b: ['a']} : {})
    })

    it('reports only direct overlaps in a chain, by start', () => {
        expect(summary([book('c', 5, 8), book('b', 2, 6), book('a', 1, 3)])).toEqual({
            a: ['b'],
            b: ['a', 'c'],
            c: ['b'],
        })
    })

    it('ignores overlaps that share nothing', () => {
        expect(
            summary([book('a', 1, 5, ['x'], ['ann']), book('b', 1, 5, ['y'], ['bob']), book('c', 1, 5, []), {
                key: 'd',
                start: 1,
                end: 5
            }]),
        ).toEqual({})
    })

    it('does not mistake a resource for an attendee with the same id', () => {
        expect(summary([book('a', 1, 5, ['same']), book('b', 1, 5, [], ['same'])])).toEqual({})
    })

    it('lists everything two bookings share, once', () => {
        const conflicts = findConflicts([
            book('a', 1, 5, ['x', 'x', 'y'], ['ann', 'bob']),
            book('b', 2, 6, ['x', 'y', 'z'], ['bob']),
        ])
        expect(conflicts.get('a')).toMatchObject([
            {booking: {key: 'b'}, resourceIds: ['x', 'y'], attendeeIds: ['bob']},
        ])
    })
})

describe('conflictsWith', () => {
    it('names what is in the way, and ignores the earlier version of the same booking', () => {
        const bookings = [book('late', 4, 6), book('moved', 1, 5), book('early', 1, 3), book('elsewhere', 1, 9, ['other'])]
        expect(conflictsWith(book('moved', 2, 5), bookings).map(({booking}) => booking.key)).toEqual(['early', 'late'])
    })

    it('agrees with findConflicts', () => {
        const random = createRandom(3)
        for (let round = 0; round < 100; round += 1) {
            const bookings = Array.from({length: 40}, (_, index) => {
                const start = random(100)
                return book(`b${index}`, start, start + random(12), [`r${random(4)}`], [`p${random(6)}`, `p${random(6)}`])
            })
            const all = findConflicts(bookings)
            for (const booking of bookings) {
                const keys = (all.get(booking.key) ?? []).map((conflict) => conflict.booking.key).sort()
                expect(keys).toEqual(conflictsWith(booking, bookings).map((conflict) => conflict.booking.key).sort())
            }
        }
    })
})

it.each([
  ['declined', 0],
  ['pending', 1],
  ['tentative', 1],
  ['accepted', 1],
] as const)('counts someone who is %s as busy %i times', (status, count) => {
  const booking = (key: string, own: 'accepted' | typeof status) => ({
    key,
    start: 0,
    end: 10,
    attendees: [{ id: 'ana', name: 'Ana', status: own }],
  })
  const [subject, other] = [booking('a', 'accepted'), booking('b', status)]
  expect(conflictsWith(subject, [other])).toHaveLength(count)
  expect(conflictsWith(other, [subject])).toHaveLength(count)
  expect(findConflicts([subject, other]).size).toBe(count * 2)
})
