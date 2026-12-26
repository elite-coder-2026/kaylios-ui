import type { Baseline, Dependency, GanttTask, Scheduling, WorkCalendar, WorkTask } from '../components/GanttChart'

/** What this application keeps with a task. */
export interface Note {
  note: string
}

export interface DemoProject {
  calendar: WorkCalendar
  projectStart: string
  tasks: readonly GanttTask<Note>[]
  dependencies: readonly Dependency[]
}

const DAY = 480
const HOURS = [
  { start: '08:00', end: '12:00' },
  { start: '13:00', end: '17:00' },
]
const week: WorkCalendar['week'] = { 1: HOURS, 2: HOURS, 3: HOURS, 4: HOURS, 5: HOURS, 6: [], 7: [] }

const people = {
  ana: { id: 'ana', name: 'Ana Silva' },
  ben: { id: 'ben', name: 'Ben Okafor' },
  chloe: { id: 'chloe', name: 'Chloe Martin' },
  dev: { id: 'dev', name: 'Dev Patel' },
}

const summary = (id: string, name: string, parentId: string | null = null): GanttTask<Note> => ({ kind: 'summary', id, parentId, name })
const work = (id: string, parentId: string | null, name: string, days: number, more: Partial<WorkTask<Note>> = {}): GanttTask<Note> => ({
  kind: 'task',
  id,
  parentId,
  name,
  durationMinutes: days * DAY,
  progress: 0,
  scheduling: { mode: 'auto' },
  ...more,
})
const milestone = (id: string, parentId: string | null, name: string, scheduling: Scheduling = { mode: 'auto' }): GanttTask<Note> => ({
  kind: 'milestone',
  id,
  parentId,
  name,
  complete: false,
  scheduling,
})
const link = (fromId: string, toId: string, type: Dependency['type'] = 'FS', lagDays = 0): Dependency => ({
  id: `${fromId}-${type}-${toId}`,
  fromId,
  toId,
  type,
  lagMinutes: lagDays * DAY,
})
/** Working hours in Chicago, in winter time until March 8 and in summer time after it. */
const planned = (start: string, end: string): { baseline: Baseline } => ({ baseline: { start: `${start}-06:00`, end: `${end}-06:00` } })

const { ana, ben, chloe, dev } = people

/** 40 rows with every dependency type, baselines, and a fixed date that its dependency does not allow. */
const construction: DemoProject = {
  calendar: { timeZone: 'America/Chicago', week, exceptions: [{ date: '2026-05-25', intervals: [] }] },
  projectStart: '2026-03-02T14:00:00Z',
  tasks: [
    summary('site', 'Site work'),
    work('survey', 'site', 'Survey the site', 2, { progress: 100, assignees: [ana], ...planned('2026-03-02T08:00', '2026-03-03T17:00') }),
    work('permit', 'site', 'Get the permits', 4, { progress: 100, assignees: [chloe], ...planned('2026-03-02T08:00', '2026-03-04T17:00') }),
    work('clear', 'site', 'Clear and level the ground', 3, { progress: 60, assignees: [ben], ...planned('2026-03-04T08:00', '2026-03-06T17:00') }),
    work('fence', 'site', 'Put up a fence', 1, { progress: 100, assignees: [ben] }),
    milestone('siteReady', 'site', 'Site ready'),
    summary('found', 'Foundations'),
    work('dig', 'found', 'Dig the trenches', 4, { progress: 10, assignees: [ben], ...planned('2026-03-06T08:00', '2026-03-11T17:00') }),
    work('rebar', 'found', 'Place the steel', 3, { assignees: [dev], ...planned('2026-03-10T08:00', '2026-03-12T17:00') }),
    work('pour', 'found', 'Pour the concrete', 1.5, { assignees: [ana, ben], meta: { note: 'Order two days ahead.' } }),
    work('cure', 'found', 'Let the concrete harden', 5),
    milestone('foundDone', 'found', 'Foundations ready'),
    summary('frame', 'Frame and roof'),
    work('floor', 'frame', 'Ground floor', 4, { assignees: [dev] }),
    work('walls', 'frame', 'Outside walls', 8, { assignees: [ben, dev] }),
    work('inner', 'frame', 'Inside walls', 5, { assignees: [dev] }),
    work('trusses', 'frame', 'Roof trusses', 3, { assignees: [ben] }),
    work('roof', 'frame', 'Cover the roof', 5, { assignees: [ben], scheduling: { mode: 'manual', start: '2026-04-13T13:00:00Z' }, meta: { note: 'The crane is booked.' } }),
    work('windows', 'frame', 'Windows and doors', 4, { assignees: [chloe] }),
    milestone('dry', 'frame', 'House is dry'),
    summary('services', 'Services'),
    summary('water', 'Water and heating', 'services'),
    work('pipes', 'water', 'Lay the pipes', 5, { assignees: [chloe] }),
    work('boiler', 'water', 'Install the boiler', 2, { assignees: [chloe] }),
    work('radiators', 'water', 'Hang the radiators', 3, { assignees: [chloe] }),
    summary('power', 'Electricity', 'services'),
    work('cables', 'power', 'Lay the cables', 5, { assignees: [dev] }),
    work('board', 'power', 'Connect the main board', 1, { assignees: [dev] }),
    work('testPower', 'power', 'Test the circuits', 1, { assignees: [dev] }),
    summary('finish', 'Finishing'),
    work('insulate', 'finish', 'Insulate', 4, { assignees: [ben] }),
    work('plaster', 'finish', 'Plaster', 6, { assignees: [ana] }),
    work('paint', 'finish', 'Paint', 5, { assignees: [ana] }),
    work('floors', 'finish', 'Lay the floors', 4, { assignees: [ben] }),
    work('kitchen', 'finish', 'Fit the kitchen', 3, { assignees: [chloe] }),
    work('outside', 'finish', 'Garden and driveway', 6, { scheduling: { mode: 'auto', constraint: { type: 'startNoEarlierThan', date: '2026-05-18T13:00:00Z' } } }),
    summary('handover', 'Handover'),
    work('clean', 'handover', 'Clean the house', 2),
    work('inspect', 'handover', 'Final inspection', 1, { scheduling: { mode: 'auto', constraint: { type: 'finishNoLaterThan', date: '2026-06-19T22:00:00Z' } } }),
    milestone('keys', 'handover', 'Hand over the keys'),
  ],
  dependencies: [
    link('survey', 'clear'),
    link('survey', 'fence', 'SS', 1),
    link('permit', 'siteReady'),
    link('clear', 'siteReady'),
    link('siteReady', 'dig'),
    link('dig', 'rebar', 'SS', 2),
    link('dig', 'rebar', 'FF', 1),
    link('rebar', 'pour'),
    link('pour', 'cure'),
    link('cure', 'foundDone'),
    link('foundDone', 'floor'),
    link('floor', 'walls', 'FS', -1),
    link('walls', 'inner', 'SS', 3),
    link('walls', 'trusses'),
    link('trusses', 'roof'),
    link('walls', 'windows'),
    link('roof', 'dry'),
    link('windows', 'dry'),
    link('inner', 'pipes'),
    link('pipes', 'boiler'),
    link('boiler', 'radiators', 'FF', 1),
    link('inner', 'cables'),
    link('cables', 'board'),
    link('board', 'testPower'),
    link('dry', 'insulate'),
    link('pipes', 'plaster'),
    link('cables', 'plaster'),
    link('insulate', 'plaster'),
    link('plaster', 'paint', 'FS', 3),
    link('paint', 'floors'),
    link('floors', 'kitchen'),
    link('kitchen', 'clean'),
    link('radiators', 'clean'),
    link('testPower', 'clean'),
    link('outside', 'clean', 'FF'),
    // The cleaning crew can only leave once the inspection has begun.
    link('clean', 'inspect', 'SF', 4),
    link('clean', 'inspect'),
    link('inspect', 'keys'),
  ],
}

const manual = (start: string): Partial<WorkTask<Note>> => ({ scheduling: { mode: 'manual', start } })

/** A release in Berlin over the Easter holidays, with dates that people have agreed on. */
const release: DemoProject = {
  calendar: {
    timeZone: 'Europe/Berlin',
    week: { ...week, 5: [{ start: '08:00', end: '14:00' }] },
    exceptions: [
      { date: '2026-04-03', intervals: [] },
      { date: '2026-04-06', intervals: [] },
      { date: '2026-05-01', intervals: [] },
      // A Saturday for the release itself.
      { date: '2026-04-25', intervals: [{ start: '10:00', end: '16:00' }] },
    ],
  },
  projectStart: '2026-03-23T07:00:00Z',
  tasks: [
    summary('plan', 'Planning'),
    work('scope', 'plan', 'Agree on the scope', 2, { progress: 100, assignees: [ana] }),
    work('kickoff', 'plan', 'Kick-off workshop', 0.5, { ...manual('2026-03-25T08:00:00Z'), assignees: [ana, ben, chloe, dev] }),
    summary('build', 'Development'),
    work('api', 'build', 'New API', 6, { progress: 30, assignees: [dev] }),
    work('app', 'build', 'App screens', 8, { progress: 20, assignees: [chloe] }),
    work('migrate', 'build', 'Move the data', 3, { assignees: [dev] }),
    milestone('freeze', 'build', 'Code freeze', { mode: 'auto', constraint: { type: 'mustStartOn', date: '2026-04-15T15:00:00Z' } }),
    summary('test', 'Testing'),
    work('auto', 'test', 'Automatic tests', 5, { assignees: [ben] }),
    work('security', 'test', 'Security review', 3, { ...manual('2026-04-16T06:00:00Z'), readOnly: true, meta: { note: 'Booked with an outside company.' } }),
    work('fix', 'test', 'Fix what was found', 3, { assignees: [chloe, dev] }),
    summary('ship', 'Release'),
    work('notes', 'ship', 'Release notes', 1, { assignees: [ana] }),
    work('deploy', 'ship', 'Deploy', 0.5, { ...manual('2026-04-25T08:00:00Z'), assignees: [dev] }),
    milestone('live', 'ship', 'Version 5 is live'),
  ],
  dependencies: [
    link('scope', 'kickoff'),
    link('kickoff', 'api'),
    link('kickoff', 'app'),
    link('api', 'migrate'),
    link('app', 'freeze'),
    link('migrate', 'freeze'),
    link('api', 'auto', 'SS', 3),
    link('freeze', 'security'),
    link('security', 'fix'),
    link('auto', 'fix'),
    link('fix', 'deploy'),
    link('fix', 'notes', 'FF', 1),
    link('deploy', 'live'),
  ],
}

const SIZE = 10_000
/** Rows in one work package: a summary and 19 tasks. */
const PACKAGE = 20
/** Packages that run side by side. */
const TEAMS = 10

/** 10,000 rows and 10,000 dependencies over several years. The same every time. */
const generate = (): DemoProject => {
  const tasks: GanttTask<Note>[] = []
  const dependencies: Dependency[] = []
  for (let index = 0; index < SIZE; index += 1) {
    const place = index % PACKAGE
    if (place === 0) {
      tasks.push(summary(`t${index}`, `Work package ${index / PACKAGE + 1}`))
      continue
    }
    tasks.push(work(`t${index}`, `t${index - place}`, `Task ${index}`, 1 + ((index * 7919) % 5), { progress: (index * 31) % 101 }))
    // After the task above it, or after the last task of the team's package before.
    const before = place > 1 ? index - 1 : index - 1 - PACKAGE * TEAMS + PACKAGE - 1
    if (before > 0) dependencies.push(link(`t${before}`, `t${index}`, index % 9 === 0 ? 'SS' : 'FS', index % 9 === 0 ? 1 : 0))
  }
  // Some that go from one team to the next.
  for (let index = 45; dependencies.length < SIZE; index += 17) {
    if (index % PACKAGE > 1) dependencies.push(link(`t${index - PACKAGE}`, `t${index}`, 'FF'))
  }
  return { calendar: { timeZone: 'America/Chicago', week, exceptions: [] }, projectStart: '2026-03-02T14:00:00Z', tasks, dependencies }
}

export const projectNames = { construction: 'Building a house', release: 'Software release', generated: '10,000 tasks' }
export type ProjectName = keyof typeof projectNames

export const createProject = (name: ProjectName): DemoProject =>
  name === 'construction' ? construction : name === 'release' ? release : generate()
