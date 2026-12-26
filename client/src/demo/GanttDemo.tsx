import { useMemo, useRef, useState } from 'react'
import { ThemeProvider } from 'styled-components'
import { lightTheme as calendarTheme } from '../components/EventCalendar'
import { applyChangeSet, darkTheme, GanttChart, ganttColumns, lightTheme } from '../components/GanttChart'
import type { ChangeSet, GanttColumn, ZoomLevel } from '../components/GanttChart'
import { Dropdown } from '../components/GanttChart/components/Dropdown/Dropdown'
import { createProject, projectNames } from './ganttData'
import type { DemoProject, Note, ProjectName } from './ganttData'
import * as S from './GanttDemo.styles'

const zoomLevels: readonly ZoomLevel[] = ['hour', 'day', 'week', 'month', 'quarter']
const columns: readonly GanttColumn<Note>[] = [
  ...Object.values(ganttColumns),
  { id: 'note', header: 'Note', width: 220, renderCell: ({ task }) => task.meta?.note ?? '' },
]

/** Three projects, with switches for what the chart can show and for a server that is slow or fails. */
export const GanttDemo = () => {
  const [name, setName] = useState<ProjectName>('construction')
  const [zoom, setZoom] = useState<ZoomLevel>('day')
  const [isDark, setIsDark] = useState(false)
  const [isRtl, setIsRtl] = useState(false)
  const [isCritical, setIsCritical] = useState(true)
  const [hasBaselines, setHasBaselines] = useState(true)
  const [isSlow, setIsSlow] = useState(false)
  const [isFailing, setIsFailing] = useState(false)
  const theme = useMemo(() => ({ eventCalendar: calendarTheme, gantt: isDark ? darkTheme : lightTheme }), [isDark])

  const switches = [
    { label: 'Dark', isOn: isDark, set: setIsDark },
    { label: 'Right to left', isOn: isRtl, set: setIsRtl },
    { label: 'Critical path', isOn: isCritical, set: setIsCritical },
    { label: 'Baselines', isOn: hasBaselines, set: setHasBaselines },
    { label: 'Slow saves', isOn: isSlow, set: setIsSlow },
    { label: 'Failing saves', isOn: isFailing, set: setIsFailing },
  ]
  const save = async (): Promise<void> => {
    await new Promise((resolve) => setTimeout(resolve, isSlow ? 2000 : 50))
    if (isFailing) throw new Error('The server did not answer.')
  }
  return (
    <ThemeProvider theme={theme}>
      <S.Page dir={isRtl ? 'rtl' : 'ltr'}>
        <S.Heading>Gantt chart</S.Heading>
        <S.Settings>
          <S.Choice>
            <Dropdown
              label="Project"
              value={name}
              options={(['construction', 'release', 'generated'] as const).map((value) => ({ value, label: projectNames[value] }))}
              onChange={setName}
            />
          </S.Choice>
          <S.Choice>
            <Dropdown
              label="Zoom"
              value={zoom}
              options={zoomLevels.map((value) => ({ value, label: value[0]?.toUpperCase() + value.slice(1) }))}
              onChange={setZoom}
            />
          </S.Choice>
          {switches.map(({ label, isOn, set }) => (
            <label key={label}>
              <input type="checkbox" checked={isOn} onChange={(event) => set(event.target.checked)} /> {label}
            </label>
          ))}
        </S.Settings>
        <S.Chart>
          <ProjectChart
            // A chart of its own for each project, so that undo does not reach into another one.
            key={name}
            initial={name}
            zoom={zoom}
            onZoomChange={setZoom}
            showCriticalPath={isCritical}
            showBaselines={hasBaselines}
            save={save}
          />
        </S.Chart>
      </S.Page>
    </ThemeProvider>
  )
}

interface ProjectChartProps {
  initial: ProjectName
  zoom: ZoomLevel
  onZoomChange: (zoom: ZoomLevel) => void
  showCriticalPath: boolean
  showBaselines: boolean
  /** Rejects when the server fails. */
  save: () => Promise<void>
}

/** Keeps one project, as an application would. */
const ProjectChart = ({ initial, save, ...view }: ProjectChartProps) => {
  const [project, setProject] = useState<DemoProject>(() => createProject(initial))
  const saved = useRef(project)
  const handleChange = async (changes: ChangeSet<Note>): Promise<void> => {
    await save()
    const applied = applyChangeSet(saved.current, changes)
    if (!applied.ok) throw new Error(applied.message)
    saved.current = { ...saved.current, tasks: applied.tasks, dependencies: applied.dependencies }
    setProject(saved.current)
  }
  return (
    <GanttChart<Note>
      {...project}
      {...view}
      columns={columns}
      onChange={handleChange}
      renderEditorFields={({ meta, onMetaChange }) => (
        <S.Note>
          Note
          <S.NoteInput value={meta?.note ?? ''} onChange={(event) => onMetaChange({ note: event.target.value })} />
        </S.Note>
      )}
    />
  )
}
