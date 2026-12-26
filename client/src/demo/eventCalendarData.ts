import { DateTime } from 'luxon'
import type { AllDayEvent, Attendee, CalendarEvent, Resource, TimedEvent, Weekday } from '../components/EventCalendar'

const ZONE = 'America/Chicago'
export const DEMO_ROOMS: readonly Resource[] = [
  { id: 'atlas', name: 'Atlas', color: '#2563eb' },
  { id: 'borealis', name: 'Borealis', color: '#0d9488' },
  { id: 'cascade', name: 'Cascade', color: '#d97706' },
]
const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6]
const ana: Attendee = { id: 'ana', name: 'Ana Silva', email: 'ana@example.com', status: 'accepted' }
const ben: Attendee = { id: 'ben', name: 'Ben Okafor', email: 'ben@example.com', status: 'tentative' }
const chen: Attendee = { id: 'chen', name: 'Chen Wei', status: 'pending' }

/** One set of events for every configuration. Days count from today, so the demo always opens on something. */
export const createDemoEvents = (): CalendarEvent[] => {
  const today = DateTime.now().setZone(ZONE).startOf('day')
  const timed = (
    id: string,
    title: string,
    day: number,
    time: string,
    minutes: number,
    more: Partial<TimedEvent> = {},
  ): TimedEvent => {
    const [hour = 0, minute = 0] = time.split(':').map(Number)
    const start = today.plus({ days: day }).set({ hour, minute })
    return {
      id,
      title,
      kind: 'timed',
      start: start.toUTC().toISO() ?? '',
      end: start.plus({ minutes }).toUTC().toISO() ?? '',
      timeZone: ZONE,
      ...more,
    }
  }
  const allDay = (id: string, title: string, day: number, days: number, more: Partial<AllDayEvent> = {}): AllDayEvent => ({
    id,
    title,
    kind: 'allDay',
    startDate: today.plus({ days: day }).toISODate() ?? '',
    endDate: today.plus({ days: day + days }).toISODate() ?? '',
    ...more,
  })
  return [
    timed('standup', 'Team standup', -14, '09:00', 15, {
      attendees: [ana, ben, chen],
      recurrence: { frequency: 'daily', interval: 1, end: { type: 'never' } },
    }),
    timed('planning', 'Planning', -7, '15:00', 60, {
      attendees: [chen],
      resourceIds: ['cascade'],
      recurrence: {
        frequency: 'weekly',
        weekdays: WEEKDAYS.filter((weekday) => weekday === today.weekday % 7),
        interval: 1,
        end: { type: 'count', count: 6 },
      },
    }),
    timed('review', 'Design review', 0, '10:00', 90, {
      attendees: [ana, ben],
      resourceIds: ['atlas'],
      location: 'Building A',
      description: 'Bring the latest drawings.',
      color: '#8b5cf6',
    }),
    timed('interview', 'Interview', 0, '11:00', 60, { attendees: [ana], resourceIds: ['borealis'], color: '#0d9488' }),
    timed('lunch', 'Lunch', 0, '11:30', 60, { color: '#d97706' }),
    timed('call', 'Quick call', 0, '13:00', 5),
    timed('sync', 'Budget sync', 0, '13:05', 45, { resourceIds: ['atlas', 'cascade'] }),
    timed('tokyo', 'Tokyo handover', 1, '18:00', 30, { attendees: [ben], timeZone: 'Asia/Tokyo' }),
    timed('deploy', 'Night deploy', 1, '22:00', 300, { color: '#dc2626' }),
    allDay('conference', 'Conference', -7, 5, { color: '#2563eb' }),
    allDay('sprint', 'Sprint 12', -5, 14, { color: '#16a34a' }),
    allDay('holiday', 'Office closed', 0, 1, { readOnly: true }),
    ...Array.from({ length: 7 }, (_, index) =>
      timed(`slot-${index}`, `Customer visit ${index + 1}`, 4, `${10 + index}:00`, 45, { resourceIds: ['borealis'] }),
    ),
  ]
}
