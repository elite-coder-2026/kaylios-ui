import { useRef, useState } from 'react'
import { ThemeProvider } from 'styled-components'
import { darkTheme, EventCalendar, lightTheme } from '../components/EventCalendar'
import type {
  BusinessHours,
  EventCalendarProps,
  EventChange,
  EventDeletion,
  EventDraft,
} from '../components/EventCalendar'
import { createDemoEvents, DEMO_ROOMS } from './eventCalendarData'
import * as S from './EventCalendarDemo.styles'

const OFFICE_HOURS: readonly BusinessHours[] = [{ weekdays: [1, 2, 3, 4, 5], startHour: 8, endHour: 18 }]

interface Configuration {
  id: string
  label: string
  description: string
  props: Partial<EventCalendarProps>
}

/** The same component and the same events. Only the props differ. */
const CONFIGURATIONS: readonly [Configuration, ...Configuration[]] = [
  {
    id: 'events',
    label: 'Event calendar',
    description: 'Month view first, with all-day and multi-day events.',
    props: { defaultView: 'month', availableViews: ['month', 'week', 'day', 'agenda'] },
  },
  {
    id: 'meetings',
    label: 'Meetings',
    description: 'Week view first. Overlapping meetings with the same attendee are marked as conflicts.',
    props: {
      defaultView: 'week',
      availableViews: ['week', 'day', 'agenda'],
      businessHours: OFFICE_HOURS,
      maxDurationMinutes: 480,
    },
  },
  {
    id: 'resources',
    label: 'Resource schedule',
    description: 'Rooms side by side. A room or a person cannot be booked twice at the same time.',
    props: {
      defaultView: 'resource',
      availableViews: ['resource', 'week', 'agenda'],
      resources: DEMO_ROOMS,
      businessHours: OFFICE_HOURS,
      allowOverlap: false,
    },
  },
]
const TIME_ZONES = ['America/Chicago', 'Europe/London', 'Asia/Kolkata', 'Asia/Tokyo']
const LOCALES = ['en-US', 'en-GB', 'de-DE', 'ja-JP', 'ar-EG']

interface ChoiceProps {
  label: string
  options: readonly { value: string; label: string }[]
  value: string
  onChange: (value: string) => void
}

const Choice = ({ label, options, value, onChange }: ChoiceProps) => (
  <S.Controls role="group" aria-label={label}>
    <S.Label>{label}</S.Label>
    {options.map((option) => (
      <S.Switch
        key={option.value}
        type="button"
        aria-pressed={option.value === value}
        onClick={() => onChange(option.value)}
      >
        {option.label}
      </S.Switch>
    ))}
  </S.Controls>
)
const toOptions = (values: readonly string[]) => values.map((value) => ({ value, label: value }))

export const EventCalendarDemo = () => {
  const [events, setEvents] = useState(createDemoEvents)
  const [configurationId, setConfigurationId] = useState('events')
  const [timeZone, setTimeZone] = useState('America/Chicago')
  const [locale, setLocale] = useState('en-US')
  const [isDark, setIsDark] = useState(false)
  const [isRightToLeft, setIsRightToLeft] = useState(false)
  const [isSlow, setIsSlow] = useState(false)
  const [isFailing, setIsFailing] = useState(false)
  // A save looks at this when it finishes, so the switch also works while one is waiting.
  const shouldFail = useRef(false)
  const nextId = useRef(1)
  const configuration = CONFIGURATIONS.find(({ id }) => id === configurationId) ?? CONFIGURATIONS[0]

  const add = (draft: EventDraft) => {
    const id = `new-${nextId.current++}`
    setEvents((current) => [...current, { ...draft, id }])
  }
  /** Stands in for a server. */
  const send = async () => {
    await new Promise((resolve) => setTimeout(resolve, isSlow ? 2000 : 150))
    if (shouldFail.current) throw new Error('The demo is set to fail')
  }
  const createEvent = async (draft: EventDraft) => {
    await send()
    add(draft)
  }
  const updateEvent = async ({ updated, created }: EventChange) => {
    await send()
    setEvents((current) => current.map((event) => (event.id === updated.id ? updated : event)))
    if (created) add(created)
  }
  const deleteEvent = async ({ event, updated }: EventDeletion) => {
    await send()
    setEvents((current) => current.flatMap((other) => (other.id === event.id ? (updated ?? []) : other)))
  }

  return (
    <ThemeProvider theme={{ eventCalendar: isDark ? darkTheme : lightTheme }}>
      <S.Page dir={isRightToLeft ? 'rtl' : 'ltr'}>
        <S.Title>EventCalendar demo</S.Title>
        <S.Panel>
          <Choice
            label="Configuration"
            options={CONFIGURATIONS.map(({ id, label }) => ({ value: id, label }))}
            value={configuration.id}
            onChange={setConfigurationId}
          />
          <Choice label="Time zone" options={toOptions(TIME_ZONES)} value={timeZone} onChange={setTimeZone} />
          <Choice label="Locale" options={toOptions(LOCALES)} value={locale} onChange={setLocale} />
          <S.Controls role="group" aria-label="Options">
            <S.Label>Options</S.Label>
            <S.Switch type="button" aria-pressed={isDark} onClick={() => setIsDark(!isDark)}>
              Dark theme
            </S.Switch>
            <S.Switch type="button" aria-pressed={isRightToLeft} onClick={() => setIsRightToLeft(!isRightToLeft)}>
              Right to left
            </S.Switch>
            <S.Switch type="button" aria-pressed={isSlow} onClick={() => setIsSlow(!isSlow)}>
              Slow saves
            </S.Switch>
            <S.Switch
              type="button"
              aria-pressed={isFailing}
              onClick={() => {
                shouldFail.current = !isFailing
                setIsFailing(!isFailing)
              }}
            >
              Failing saves
            </S.Switch>
          </S.Controls>
        </S.Panel>
        <S.Description>{configuration.description}</S.Description>
        <EventCalendar
          key={configuration.id}
          events={events}
          timeZone={timeZone}
          locale={locale}
          onEventCreate={createEvent}
          onEventUpdate={updateEvent}
          onEventDelete={deleteEvent}
          {...configuration.props}
        />
      </S.Page>
    </ThemeProvider>
  )
}
