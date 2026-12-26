import { use, useCallback, useEffect, useImperativeHandle, useLayoutEffect, useMemo, useReducer, useRef, useState, useSyncExternalStore } from 'react'
import type { KeyboardEvent } from 'react'
import { ThemeContext, ThemeProvider } from 'styled-components'
import type { DefaultTheme } from 'styled-components'
import { createAnnouncer } from '../EventCalendar/state/announcer'
import { ConfirmDialog } from './components/ConfirmDialog/ConfirmDialog'
import { LiveRegion } from './components/LiveRegion/LiveRegion'
import { Notices } from './components/Notices/Notices'
import { StatusMessage } from './components/StatusMessage/StatusMessage'
import { TaskEditor } from './components/TaskEditor/TaskEditor'
import type { TaskEditorProps } from './components/TaskEditor/TaskEditor.types'
import type { CellSource } from './components/TaskGrid/cells'
import { defaultColumns } from './components/TaskGrid/columns'
import { TaskGrid } from './components/TaskGrid/TaskGrid'
import type { TaskGridHandle } from './components/TaskGrid/TaskGrid.types'
import { Splitter } from './components/Splitter/Splitter'
import { Timeline } from './components/Timeline/Timeline'
import type { TimelineHandle, TimelineProps } from './components/Timeline/Timeline.types'
import { Toolbar } from './components/Toolbar/Toolbar'
import { toSupportedInstant } from './engine/calendar.ts'
import { scheduleOf } from './engine/changeSet.ts'
import { parseInstant } from './engine/instant.ts'
import type { Project } from './engine/schedule.ts'
import type { Dependency, TaskId } from './engine/types.ts'
import * as S from './GanttChart.styles'
import type { GanttChartProps, GanttColumn } from './GanttChart.types'
import { useControllable } from './hooks/useControllable'
import { scrollToRow } from './hooks/useVirtualRows'
import { describeConflict, describeFailure } from './state/describe'
import { createFormats, isValidLocale } from './state/formats'
import { FormatsContext } from './state/ganttContext'
import { createGanttStore } from './state/ganttStore'
import type { StoreOptions } from './state/ganttStore'
import { buildTree, visibleRows } from './state/tree'
import { useTaskActions } from './state/useTaskActions'
import { lightTheme } from './theme/lightTheme'
import { nextZoom } from './timeline/timeScale'
import type { ZoomLevel } from './timeline/timeScale'
import { extentOf } from './timeline/viewport'

const NOTHING_SELECTED: readonly TaskId[] = []
const DEFAULT_DAY_MINUTES = 480
const GRID_PERCENT = 45

const warn = (problem: string): void => {
  if (import.meta.env.DEV) console.warn(`GanttChart: ${problem}`)
}

export const GanttChart = <TMeta,>({
  tasks,
  dependencies,
  calendar,
  projectStart,
  isLoading = false,
  error = null,
  onRetry,
  expandedIds,
  defaultExpandedIds,
  onExpandedChange,
  selectedIds,
  defaultSelectedIds = NOTHING_SELECTED,
  onSelectionChange,
  zoom: requestedZoom,
  defaultZoom = 'day',
  onZoomChange,
  showCriticalPath = false,
  showBaselines = true,
  showToday = true,
  renderBarContent,
  renderTooltip,
  renderEditorFields,
  columns: requestedColumns = defaultColumns,
  locale,
  readOnly = false,
  canChange,
  onChange,
  ref,
}: GanttChartProps<TMeta>) => {
  const hostTheme = use(ThemeContext)
  // The chart reads only `gantt`, so the themes of other components may be missing.
  const theme = useMemo(() => ({ ...hostTheme, gantt: hostTheme?.gantt ?? lightTheme }) as DefaultTheme, [hostTheme])
  // Inside the chart, `meta` is only passed along. It comes back to these functions with the type it had.
  const columns = requestedColumns as readonly GanttColumn[]
  const renderers = { renderBarContent, renderTooltip } as Pick<TimelineProps, 'renderBarContent' | 'renderTooltip'>
  const editorFields = renderEditorFields as TaskEditorProps['renderEditorFields']
  const callbacks = { canChange, onChange } as Pick<StoreOptions, 'canChange' | 'onChange'>

  const [store] = useState(() => createGanttStore({ tasks, dependencies, calendar, projectStart }))
  const [announcer] = useState(createAnnouncer)
  // State instead of a ref, because the grid needs the element right after the first render.
  const [scroller, setScroller] = useState<HTMLDivElement | null>(null)
  const gridRef = useRef<TaskGridHandle>(null)
  const timelineRef = useRef<TimelineHandle>(null)
  const [gridPercent, setGridPercent] = useState(GRID_PERCENT)

  // The end of a save waits for a render, which then also has the data that the application has just set.
  const waiting = useRef<(() => void)[]>([])
  const isMounted = useRef(false)
  const [, renderAgain] = useReducer((count: number) => count + 1, 0)
  useLayoutEffect(() => {
    const tasksLeft = waiting.current
    isMounted.current = true
    return () => {
      isMounted.current = false
      for (const task of tasksLeft.splice(0)) task()
    }
  }, [])
  useLayoutEffect(() => {
    store.setOptions({
      ...callbacks,
      readOnly,
      announce: announcer.announce,
      whenSettled: (task) => {
        if (!isMounted.current) {
          task()
          return
        }
        waiting.current.push(task)
        renderAgain()
      },
    })
    const project: Project = { tasks, dependencies, calendar, projectStart }
    store.receive(project)
    for (const task of waiting.current.splice(0)) task()
  })

  const { run, notices, undo, redo } = useSyncExternalStore(store.subscribe, store.getState)
  const { data, result } = run
  const schedule = scheduleOf(run)
  const compiled = run.calendar.ok ? run.calendar.calendar : null
  const tree = useMemo(() => buildTree(data.tasks), [data.tasks])
  const formats = useMemo(() => createFormats(locale, calendar.timeZone), [locale, calendar.timeZone])
  const source = useMemo((): CellSource => {
    const linksTo = new Map<TaskId, Dependency[]>()
    for (const link of data.dependencies) linksTo.set(link.toId, [...(linksTo.get(link.toId) ?? []), link])
    return { tree, formats, calendar: compiled, dayMinutes: compiled?.standardDayMinutes ?? DEFAULT_DAY_MINUTES, linksTo }
  }, [tree, formats, compiled, data.dependencies])

  const problems = [
    ...result.problems.map(({ record, id, message }) => `${record} "${id}": ${message}`),
    ...(isValidLocale(locale) ? [] : [`"${locale}" is not a valid locale.`]),
  ].join('\n')
  useEffect(() => {
    if (problems !== '') warn(problems)
  }, [problems])

  // Null means that every summary is open, including ones that do not exist yet.
  const [expanded, setExpanded] = useControllable<readonly TaskId[] | null>(expandedIds, defaultExpandedIds ?? null, (ids) =>
    onExpandedChange?.([...(ids ?? [])]),
  )
  const expandedSet = useMemo(() => (expanded ? new Set(expanded) : null), [expanded])
  const isOpen = (id: TaskId): boolean => expandedSet?.has(id) ?? true
  const rows = useMemo(() => visibleRows(tree, expandedSet), [tree, expandedSet])
  const parentIds = (): TaskId[] => tree.rows.flatMap(({ task, hasChildren }) => (hasChildren ? [task.id] : []))
  const toggle = (id: TaskId): void => {
    const open = expanded ?? parentIds()
    setExpanded(open.includes(id) ? open.filter((other) => other !== id) : [...open, id])
  }

  const [selection, setSelection] = useControllable<readonly TaskId[]>(selectedIds, defaultSelectedIds, (ids) => onSelectionChange?.([...ids]))
  const selected = useMemo(() => new Set(selection), [selection])
  const [activeId, setActiveId] = useState<TaskId | null>(null)

  const [zoom, setZoomLevel] = useControllable<ZoomLevel>(requestedZoom, defaultZoom, onZoomChange)
  const setZoom = (next: ZoomLevel | null): void => {
    if (!next) return
    setZoomLevel(next)
    announcer.announce(`Zoom: ${next}.`)
  }
  const extent = useMemo(() => extentOf(data.tasks, schedule, showBaselines), [data.tasks, schedule, showBaselines])
  const [firstRender] = useState(Date.now)
  const fallbackStart = toSupportedInstant(parseInstant(projectStart) ?? firstRender)

  // The row may only exist after the summaries around it have opened.
  const [target, setTarget] = useState<{ id: TaskId } | null>(null)
  useEffect(() => {
    if (!target) return
    const index = rows.findIndex(({ task }) => task.id === target.id)
    if (index === -1) return
    if (scroller) scrollToRow(scroller, index)
    timelineRef.current?.showTask(target.id)
    // Only a new target scrolls, and everything it needs belongs to the same render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [target])
  const scrollToTask = (id: TaskId): void => {
    const closed: TaskId[] = []
    let parentId = tree.rowOf.get(id)?.task.parentId ?? null
    while (parentId !== null) {
      if (!isOpen(parentId)) closed.push(parentId)
      parentId = tree.rowOf.get(parentId)?.task.parentId ?? null
    }
    if (closed.length > 0) setExpanded([...(expanded ?? []), ...closed])
    setTarget({ id })
  }
  const scrollToDate = (date: string): void => {
    const instant = parseInstant(date)
    if (instant === null) warn(`"${date}" is not a date with a time and an offset.`)
    else timelineRef.current?.showDate(toSupportedInstant(instant))
  }
  const zoomToFit = (): void => timelineRef.current?.fit()

  const actions = useTaskActions({
    store,
    gridRef,
    tree,
    rows,
    selected,
    activeId,
    onExpand: (id) => {
      if (!isOpen(id)) setExpanded([...(expanded ?? []), id])
    },
  })

  const expandAll = (): void => setExpanded(parentIds())
  const collapseAll = (): void => setExpanded([])
  useImperativeHandle(ref, () => ({
    scrollToTask,
    scrollToDate,
    zoomToFit,
    expandAll,
    collapseAll,
    undo: actions.undo,
    redo: actions.redo,
    getSchedule: () => scheduleOf(store.getState().run),
  }))

  const canEdit = onChange !== undefined && !readOnly
  /** The task whose editor is open. */
  const [openedId, setOpenedId] = useState<TaskId | null>(null)
  const openedRow = openedId === null ? undefined : tree.rowOf.get(openedId)
  const openedEntry = openedId === null ? undefined : schedule?.tasks.get(openedId)
  // It may have been deleted or locked in the meantime.
  if (openedId !== null && (!openedRow || openedRow.task.readOnly || !canEdit)) setOpenedId(null)
  const openEditor = (id: TaskId): void => {
    const task = tree.rowOf.get(id)?.task
    if (!task || !canEdit) return
    if (task.readOnly) announcer.announce(`“${task.name}” is read-only.`)
    else setOpenedId(id)
  }
  const focusRow = useCallback((id: TaskId | null) => setActiveId(id), [])
  const handleKeyDown = (event: KeyboardEvent): void => {
    const key = event.key.toLowerCase()
    // Dialogs are elsewhere on the page, but their keys come here too.
    if (!(event.target instanceof Node && event.currentTarget.contains(event.target))) return
    // A text field has its own undo.
    if (!canEdit || !(event.ctrlKey || event.metaKey) || event.altKey || event.target instanceof HTMLInputElement) return
    if (key === 'z') (event.shiftKey ? actions.redo : actions.undo)()
    else if (key === 'y') actions.redo()
    else return
    event.preventDefault()
  }

  const needsTarget = !actions.hasTarget
  const { onlyTarget } = actions
  return (
    <ThemeProvider theme={theme}>
      <FormatsContext value={formats}>
        <S.Root onKeyDown={handleKeyDown}>
          <Toolbar
            groups={[
              ...(canEdit
                ? [
                    {
                      label: 'Tasks',
                      actions: [
                        { id: 'add', label: 'Add task', shortcut: 'Insert', onRun: () => actions.add('below') },
                        { id: 'above', label: 'Add above', shortcut: 'Shift+Insert', isDisabled: needsTarget, onRun: () => actions.add('above') },
                        {
                          id: 'edit',
                          label: 'Edit',
                          shortcut: 'Shift+Enter',
                          isDisabled: onlyTarget === null,
                          onRun: () => onlyTarget !== null && openEditor(onlyTarget),
                        },
                        { id: 'indent', label: 'Indent', shortcut: 'Alt+Shift+ArrowRight', isDisabled: needsTarget, onRun: actions.indent },
                        { id: 'outdent', label: 'Outdent', shortcut: 'Alt+Shift+ArrowLeft', isDisabled: needsTarget, onRun: actions.outdent },
                        { id: 'duplicate', label: 'Duplicate', shortcut: 'Control+D', isDisabled: needsTarget, onRun: actions.duplicate },
                        { id: 'delete', label: 'Delete', shortcut: 'Delete', isDisabled: needsTarget, onRun: actions.remove },
                      ],
                    },
                    {
                      label: 'History',
                      actions: [
                        { id: 'undo', label: 'Undo', shortcut: 'Control+Z', isDisabled: undo.length === 0, onRun: actions.undo },
                        { id: 'redo', label: 'Redo', shortcut: 'Control+Shift+Z', isDisabled: redo.length === 0, onRun: actions.redo },
                      ],
                    },
                  ]
                : []),
              {
                label: 'Summaries',
                actions: [
                  { id: 'expand', label: 'Expand all', onRun: expandAll },
                  { id: 'collapse', label: 'Collapse all', onRun: collapseAll },
                ],
              },
              {
                label: 'Zoom',
                actions: [
                  { id: 'in', label: 'Zoom in', isDisabled: !nextZoom(zoom, -1), onRun: () => setZoom(nextZoom(zoom, -1)) },
                  { id: 'out', label: 'Zoom out', isDisabled: !nextZoom(zoom, 1), onRun: () => setZoom(nextZoom(zoom, 1)) },
                  { id: 'fit', label: 'Zoom to fit', isDisabled: extent === null, onRun: zoomToFit },
                  { id: 'today', label: 'Today', onRun: () => timelineRef.current?.showDate(Date.now()) },
                ],
              },
            ]}
          />
          <StatusMessage isLoading={isLoading} error={error} onRetry={onRetry} />
          {!result.ok && !isLoading && <StatusMessage isLoading={false} error={describeFailure(result.failure, data)} onRetry={undefined} />}
          <Notices notices={notices.map(({ id, text }) => ({ id, message: text, onDismiss: () => store.dismiss(id) }))} />
          <S.Scroller ref={setScroller} data-scroller>
            <S.Panes>
              <S.GridPane $percent={gridPercent}>
                <TaskGrid
                  ref={gridRef}
                  rows={rows}
                  data={data}
                  schedule={schedule}
                  source={source}
                  columns={columns}
                  scroller={scroller}
                  isOpen={isOpen}
                  onToggle={toggle}
                  selected={selected}
                  onSelect={setSelection}
                  activeId={activeId}
                  onActivate={focusRow}
                  canEdit={canEdit}
                  actions={actions}
                  onEdit={store.execute}
                  onOpen={openEditor}
                  onDrop={actions.drop}
                  announce={announcer.announce}
                />
              </S.GridPane>
              <Splitter value={gridPercent} onChange={setGridPercent} />
              <Timeline
                ref={timelineRef}
                rows={rows}
                data={data}
                schedule={schedule}
                calendar={compiled}
                dayMinutes={source.dayMinutes}
                extent={extent}
                fallbackStart={fallbackStart}
                scroller={scroller}
                zoom={zoom}
                onZoom={setZoom}
                showCriticalPath={showCriticalPath}
                showBaselines={showBaselines}
                showToday={showToday}
                {...renderers}
                selected={selected}
                onSelect={setSelection}
                activeId={activeId}
                onActivate={focusRow}
                canEdit={canEdit}
                onPreview={store.preview}
                onEdit={store.execute}
                onOpen={openEditor}
                onRefuse={store.refuse}
                announce={announcer.announce}
              />
            </S.Panes>
          </S.Scroller>
          {openedRow && (
            <TaskEditor
              key={openedRow.task.id}
              task={openedRow.task}
              schedule={openedEntry}
              conflicts={(openedEntry?.conflicts ?? []).map((conflict) => describeConflict(conflict, data, source.dayMinutes)).join(' ')}
              hasChildren={openedRow.hasChildren}
              source={source}
              renderEditorFields={editorFields}
              onSave={(command) => {
                const outcome = store.execute(command)
                return outcome.ok ? null : outcome.reason
              }}
              onClose={() => setOpenedId(null)}
            />
          )}
          {actions.question && (
            <ConfirmDialog
              title={`Delete ${actions.question.name}?`}
              message={`${actions.question.count === 1 ? 'The task' : `The ${actions.question.count} tasks`} inside will be deleted too.`}
              confirmLabel="Delete"
              cancelLabel="Keep"
              onConfirm={() => actions.answer(true)}
              onCancel={() => actions.answer(false)}
            />
          )}
          <LiveRegion announcer={announcer} />
        </S.Root>
      </FormatsContext>
    </ThemeProvider>
  )
}
