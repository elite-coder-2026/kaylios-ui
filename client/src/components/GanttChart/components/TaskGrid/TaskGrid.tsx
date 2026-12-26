import { useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent, PointerEvent } from 'react'
import { isRightToLeft } from '../../../EventCalendar/hooks/isRightToLeft'
import type { GanttTask, TaskId } from '../../engine/types.ts'
import type { GanttColumn } from '../../GanttChart.types'
import { useRowDrag } from '../../hooks/useRowDrag'
import { scrollToRow, useVirtualRows } from '../../hooks/useVirtualRows'
import { setComplete, setEnd, setStart } from '../../state/commands'
import type { Command } from '../../state/commands'
import { describeConflict } from '../../state/describe'
import { withDescendants } from '../../state/tree'
import { NUMBER_COLUMN_WIDTH, ROW_HEIGHT } from '../../timeline/metrics'
import { CompleteEditor, DateEditor, TextEditor } from './CellEditors'
import type { EditorExit } from './CellEditors'
import { editorOf, editText, parseCell } from './cells'
import { DEFAULT_COLUMN_WIDTH, MIN_COLUMN_WIDTH } from './columns'
import * as S from './TaskGrid.styles'
import type { TaskGridProps } from './TaskGrid.types'
import { TaskRow } from './TaskRow'

const PAGE_ROWS = 10
const RESIZE_STEP = 16
/** The row above the first task. */
const HEADER = -1

interface Editing {
  taskId: TaskId
  columnId: string
  /** The cell, for editors that open beside it. */
  anchor: HTMLElement | null
}

export const TaskGrid = ({
  rows,
  data,
  schedule,
  source,
  columns,
  scroller,
  isOpen,
  onToggle,
  selected,
  onSelect,
  activeId,
  onActivate,
  canEdit,
  actions,
  onEdit,
  onOpen,
  onDrop,
  announce,
  ref,
}: TaskGridProps) => {
  const rootRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const scrollbarRef = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState(0)
  const [widths, setWidths] = useState<Record<string, number>>({})
  const [activeColumn, setActiveColumn] = useState(columns[0]?.id ?? '')
  const [isInHeader, setIsInHeader] = useState(false)
  /** Where the selection with Shift began. */
  const anchorId = useRef<TaskId | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null)
  /** Asks for the focus after the next render. A new object each time, because the cell may be the same. */
  const [focusRequest, setFocusRequest] = useState<{ isEditing: boolean } | null>(null)
  const hadFocus = useRef(false)

  const sized = useMemo(
    () => columns.map((column) => ({ ...column, width: widths[column.id] ?? column.width ?? DEFAULT_COLUMN_WIDTH })),
    [columns, widths],
  )
  const totalWidth = NUMBER_COLUMN_WIDTH + sized.reduce((sum, { width }) => sum + width, 0)
  const columnIndex = Math.max(0, sized.findIndex(({ id }) => id === activeColumn))
  const columnId = sized[columnIndex]?.id ?? ''

  const foundIndex = rows.findIndex(({ task }) => task.id === activeId)
  /** When the active row goes away, the one that takes its place becomes active. */
  const [lastIndex, setLastIndex] = useState(0)
  if (foundIndex !== -1 && foundIndex !== lastIndex) setLastIndex(foundIndex)
  const activeIndex = foundIndex === -1 ? Math.min(lastIndex, rows.length - 1) : foundIndex
  const range = useVirtualRows(scroller, rows.length)
  const rendered = rows.slice(range.first, range.end).map((row, at) => ({ row, index: range.first + at }))
  const activeRow = rows[activeIndex]
  if (activeRow && activeIndex < range.first) rendered.unshift({ row: activeRow, index: activeIndex })
  if (activeRow && activeIndex >= range.end) rendered.push({ row: activeRow, index: activeIndex })

  const findCell = (index: number, column: string): HTMLElement | null => {
    const id = rows[index]?.task.id
    const parent = index === HEADER ? rootRef.current : rendered.find((entry) => entry.index === index) && bodyRef.current
    if (!parent) return null
    const cells = parent.querySelectorAll<HTMLElement>(index === HEADER ? '[data-header]' : '[data-column]')
    return (
      [...cells].find(
        (cell) =>
          (cell.dataset.header ?? cell.dataset.column) === column &&
          (index === HEADER || cell.closest<HTMLElement>('[data-task]')?.dataset.task === id),
      ) ?? null
    )
  }

  const showColumn = (index: number): void => {
    const scrollbar = scrollbarRef.current
    const column = sized[index]
    if (!scrollbar || !column) return
    const sign = isRightToLeft(scrollbar) ? -1 : 1
    const start = sized.slice(0, index).reduce((sum, { width }) => sum + width, index === 0 ? 0 : NUMBER_COLUMN_WIDTH)
    const end = (index === 0 ? NUMBER_COLUMN_WIDTH : 0) + start + column.width
    const at = scrollbar.scrollLeft * sign
    if (start < at) scrollbar.scrollLeft = start * sign
    else if (end > at + scrollbar.clientWidth) scrollbar.scrollLeft = (end - scrollbar.clientWidth) * sign
  }

  const startEditing = (task: GanttTask | undefined, column: GanttColumn | undefined, anchor: HTMLElement | null): void => {
    if (!task || !column || !anchor || !canEdit) return
    if (task.readOnly) {
      announce(`“${task.name}” is read-only.`)
      return
    }
    if (editorOf(column.field, task) !== null) setEditing({ taskId: task.id, columnId: column.id, anchor })
  }

  // The cell may only exist now, and other panels have given back the focus by now.
  useEffect(() => {
    if (!focusRequest) return
    const index = isInHeader ? HEADER : activeIndex
    const cell = findCell(index, columnId)
    if (scroller && index >= 0) scrollToRow(scroller, index)
    showColumn(columnIndex)
    // An editor takes the focus itself.
    if (!focusRequest.isEditing) cell?.focus({ preventScroll: true })
    // Only a new request moves the focus, and everything it needs belongs to the same render.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [focusRequest])

  // The focused row may have been deleted or closed. The focus must not fall back to the page.
  useEffect(() => {
    if (hadFocus.current && document.activeElement === document.body) findCell(isInHeader ? HEADER : activeIndex, columnId)?.focus()
  })

  const goTo = (index: number, column = columnIndex): void => {
    const row = rows[Math.min(index, rows.length - 1)]
    setIsInHeader(index === HEADER || !row)
    if (index !== HEADER && row) onActivate(row.task.id)
    setActiveColumn(sized[Math.max(0, Math.min(column, sized.length - 1))]?.id ?? '')
    setFocusRequest({ isEditing: false })
  }

  useImperativeHandle(ref, () => {
    const show = (id: TaskId, isEditing: boolean) => {
      setIsInHeader(false)
      onActivate(id)
      const nameColumn = columns.find(({ field }) => field === 'name')
      if (isEditing && nameColumn) {
        setActiveColumn(nameColumn.id)
        setEditing({ taskId: id, columnId: nameColumn.id, anchor: null })
      }
      setFocusRequest({ isEditing: isEditing && nameColumn !== undefined })
    }
    return { focusTask: (id) => show(id, false), editName: (id) => show(id, true) }
  }, [columns, onActivate])

  const selectTo = (index: number): void => {
    const from = Math.max(0, rows.findIndex(({ task }) => task.id === (anchorId.current ?? activeId)))
    onSelect(rows.slice(Math.min(from, index), Math.max(from, index) + 1).map(({ task }) => task.id))
  }
  const toggleSelected = (id: TaskId): void => {
    anchorId.current = id
    onSelect(selected.has(id) ? [...selected].filter((other) => other !== id) : [...selected, id])
  }

  const resize = (id: string, width: number): void =>
    setWidths((old) => ({ ...old, [id]: Math.max(MIN_COLUMN_WIDTH, Math.round(width)) }))

  const { drop, startDrag } = useRowDrag({
    rows,
    gridRef: rootRef,
    bodyRef,
    scroller,
    isOpen,
    canDrop: (draggedId, { targetId }) => {
      const ids = selected.has(draggedId) ? selected : [draggedId]
      return !withDescendants(source.tree, ids).has(targetId)
    },
    onDrop: (draggedId, { targetId, position }) => onDrop(draggedId, targetId, position),
  })

  const handleShortcut = (event: KeyboardEvent): boolean => {
    const { key } = event
    const command = event.ctrlKey || event.metaKey
    const isRtl = isRightToLeft(event.currentTarget)
    if (event.altKey && event.shiftKey && canEdit) {
      const deeper = isRtl ? 'ArrowLeft' : 'ArrowRight'
      if (key === 'ArrowLeft' || key === 'ArrowRight') (key === deeper ? actions.indent : actions.outdent)()
      else if (key === 'ArrowUp' || key === 'ArrowDown') actions.shift(key === 'ArrowUp' ? 'up' : 'down')
      else return false
      return true
    }
    if (event.altKey) return false
    if (command && key.toLowerCase() === 'a') {
      onSelect(rows.map(({ task }) => task.id))
      return true
    }
    if (!canEdit) return false
    if (command && key.toLowerCase() === 'd') actions.duplicate()
    else if (key === 'Insert') actions.add(event.shiftKey ? 'above' : 'below')
    else if (key === 'Delete') actions.remove()
    else return false
    return true
  }

  const handleHeaderKey = (event: KeyboardEvent): boolean => {
    const forward = isRightToLeft(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight'
    const direction = event.key === forward ? 1 : -1
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      if (event.altKey) resize(columnId, (sized[columnIndex]?.width ?? DEFAULT_COLUMN_WIDTH) + direction * RESIZE_STEP)
      else goTo(HEADER, columnIndex + direction)
    } else if (event.key === 'ArrowDown') goTo(0)
    else if (event.key === 'Home') goTo(HEADER, 0)
    else if (event.key === 'End') goTo(HEADER, sized.length - 1)
    else return false
    return true
  }

  const handleRowKey = (event: KeyboardEvent): boolean => {
    const row = rows[activeIndex]
    if (!row || event.altKey) return false
    const { task, hasChildren } = row
    const isName = sized[columnIndex]?.field === 'name'
    const command = event.ctrlKey || event.metaKey
    const forward = isRightToLeft(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight'
    const moveTo = (index: number): void => {
      const next = Math.max(0, Math.min(index, rows.length - 1))
      if (event.shiftKey) {
        anchorId.current ??= task.id
        selectTo(next)
      } else anchorId.current = null
      goTo(next)
    }
    switch (event.key) {
      case 'ArrowDown':
        moveTo(activeIndex + 1)
        return true
      case 'ArrowUp':
        if (activeIndex === 0 && !event.shiftKey) goTo(HEADER)
        else moveTo(activeIndex - 1)
        return true
      case 'PageDown':
        moveTo(activeIndex + PAGE_ROWS)
        return true
      case 'PageUp':
        moveTo(activeIndex - PAGE_ROWS)
        return true
      case 'ArrowLeft':
      case 'ArrowRight':
        if (event.key === forward) {
          if (isName && hasChildren && !isOpen(task.id)) onToggle(task.id)
          else goTo(activeIndex, columnIndex + 1)
        } else if (isName && hasChildren && isOpen(task.id)) onToggle(task.id)
        else if (columnIndex === 0 && task.parentId !== null) goTo(rows.findIndex((other) => other.task.id === task.parentId))
        else goTo(activeIndex, columnIndex - 1)
        return true
      case 'Home':
        goTo(command ? 0 : activeIndex, command ? columnIndex : 0)
        return true
      case 'End':
        goTo(command ? rows.length - 1 : activeIndex, command ? columnIndex : sized.length - 1)
        return true
      case ' ':
        toggleSelected(task.id)
        return true
      case 'Enter':
      case 'F2':
        if (event.shiftKey && event.key === 'Enter') {
          onOpen(task.id)
          return true
        }
        startEditing(task, sized[columnIndex], findCell(activeIndex, columnId))
        return true
      default:
        return false
    }
  }

  const handleKeyDown = (event: KeyboardEvent): void => {
    // Keys in an editor belong to the editor.
    const cell = event.target instanceof HTMLElement && (event.target.dataset.column ?? event.target.dataset.header)
    if (cell === undefined || cell === false) return
    if (handleShortcut(event) || (isInHeader ? handleHeaderKey(event) : handleRowKey(event))) event.preventDefault()
  }

  /** The cell under a mouse event, unless it was meant for an editor. */
  const locate = (event: MouseEvent | PointerEvent) => {
    if (!(event.target instanceof Element)) return null
    const element = event.target
    const rowElement = element.closest<HTMLElement>('[data-task]')
    const index = rows.findIndex(({ task }) => task.id === rowElement?.dataset.task)
    const row = rows[index]
    if (!row || element.closest('input, button, [role="dialog"], [role="listbox"]')) return null
    return { element, row, index, cell: element.closest<HTMLElement>('[data-column]') }
  }

  const handleClick = (event: MouseEvent): void => {
    const target = locate(event)
    if (!target) return
    const { element, row, index, cell } = target
    if (element.closest('[data-toggle]')) {
      onToggle(row.task.id)
      return
    }
    const column = sized.findIndex(({ id }) => id === cell?.dataset.column)
    if (event.shiftKey) selectTo(index)
    else if (event.ctrlKey || event.metaKey) toggleSelected(row.task.id)
    else {
      anchorId.current = row.task.id
      onSelect([row.task.id])
    }
    goTo(index, column === -1 ? columnIndex : column)
  }

  const editingRow = rows.find(({ task }) => task.id === editing?.taskId)
  const editingColumn = sized.find(({ id }) => id === editing?.columnId)
  // The task may have been deleted, hidden or locked while it was edited.
  if (editing && (!editingRow || !editingColumn || !canEdit || editorOf(editingColumn.field, editingRow.task) === null)) setEditing(null)

  const closeEditor = (exit: EditorExit): void => {
    setEditing(null)
    if (exit === 'leave') return
    const step = exit === 'next' ? 1 : exit === 'previous' ? -1 : 0
    goTo(activeIndex, columnIndex + step)
  }
  const save = (command: Command): string | null => {
    const outcome = onEdit(command)
    return outcome.ok ? null : outcome.reason
  }

  const renderEditor = () => {
    const task = editingRow?.task
    const field = editingColumn?.field
    if (!editing || !task || !editingColumn || field === undefined) return null
    const label = `${editingColumn.header}, ${task.name}`
    const scheduled = schedule?.tasks.get(task.id)
    switch (editorOf(field, task)) {
      case 'text':
        return (
          <TextEditor
            label={label}
            initialText={editText(field, task, source)}
            announce={announce}
            onClose={closeEditor}
            onSave={(text) => {
              const parsed = parseCell(field, task, text, source)
              return parsed.ok ? save(parsed.value) : parsed.message
            }}
          />
        )
      case 'date':
        return scheduled && editing.anchor ? (
          <DateEditor
            anchor={editing.anchor}
            label={editingColumn.header}
            initial={field === 'start' ? scheduled.start : scheduled.end}
            announce={announce}
            onClose={closeEditor}
            onSave={(instant) => save(field === 'start' ? setStart(task.id, instant) : setEnd(task.id, instant))}
          />
        ) : null
      case 'complete':
        return task.kind === 'milestone' && editing.anchor ? (
          <CompleteEditor
            anchor={editing.anchor}
            isComplete={task.complete}
            onClose={closeEditor}
            onSave={(isComplete) => {
              const problem = save(setComplete(task.id, isComplete))
              if (problem !== null) announce(problem)
            }}
          />
        ) : null
      case null:
        return null
    }
  }

  return (
    <S.Root
      ref={rootRef}
      role="treegrid"
      aria-label="Tasks"
      aria-multiselectable="true"
      aria-readonly={!canEdit}
      aria-rowcount={rows.length + 1}
      aria-colcount={sized.length + 1}
      onKeyDown={handleKeyDown}
      onClick={handleClick}
      onDoubleClick={(event) => {
        const target = locate(event)
        if (!target || target.element.closest('[data-toggle]')) return
        if (!target.cell) {
          // The row number.
          onOpen(target.row.task.id)
          return
        }
        startEditing(target.row.task, sized.find(({ id }) => id === target.cell?.dataset.column), target.cell)
      }}
      onPointerDown={(event) => {
        const target = locate(event)
        if (canEdit && target?.element.closest('[data-handle]')) startDrag(target.row.task.id, event)
      }}
      onWheel={(event) => {
        if (scrollbarRef.current && event.deltaX !== 0) scrollbarRef.current.scrollLeft += event.deltaX
      }}
      onFocus={() => {
        hadFocus.current = true
      }}
      onBlur={() => {
        hadFocus.current = false
      }}
    >
      <S.HeaderRow role="row" aria-rowindex={1} $offset={offset} $width={totalWidth}>
        <S.HeaderCell role="columnheader" aria-colindex={1} aria-label="Row number" $width={NUMBER_COLUMN_WIDTH}>
          #
        </S.HeaderCell>
        {sized.map(({ id, header, width }, index) => (
          <S.HeaderCell
            key={id}
            role="columnheader"
            aria-colindex={index + 2}
            aria-description="Alt and an arrow key change the width."
            tabIndex={id === columnId && (isInHeader || rows.length === 0) ? 0 : -1}
            data-header={id}
            onClick={() => goTo(HEADER, index)}
            $width={width}
          >
            <S.Text>{header}</S.Text>
            <S.Resizer
              aria-hidden="true"
              data-resizer={id}
              onClick={(event) => event.stopPropagation()}
              onPointerDown={(event) => {
                if (event.button !== 0) return
                event.preventDefault()
                event.currentTarget.setPointerCapture(event.pointerId)
              }}
              onPointerMove={(event) => {
                if (!event.currentTarget.hasPointerCapture(event.pointerId) || !event.currentTarget.parentElement) return
                const { left, right } = event.currentTarget.parentElement.getBoundingClientRect()
                resize(id, isRightToLeft(event.currentTarget) ? right - event.clientX : event.clientX - left)
              }}
            />
          </S.HeaderCell>
        ))}
      </S.HeaderRow>
      {rows.length === 0 && <S.Empty>There are no tasks yet.</S.Empty>}
      <S.Body ref={bodyRef} role="rowgroup" $height={rows.length * ROW_HEIGHT} $offset={offset} $width={totalWidth}>
        {rendered.map(({ row, index }) => {
          const entry = schedule?.tasks.get(row.task.id)
          return (
            <TaskRow
              key={row.task.id}
              row={row}
              index={index}
              schedule={entry}
              conflicts={(entry?.conflicts ?? []).map((conflict) => describeConflict(conflict, data, source.dayMinutes)).join(' ')}
              source={source}
              columns={sized}
              isOpen={isOpen(row.task.id)}
              isSelected={selected.has(row.task.id)}
              canEdit={canEdit}
              tabColumn={!isInHeader && index === activeIndex ? columnId : null}
              editing={editing?.taskId === row.task.id ? { columnId: editing.columnId, editor: renderEditor() } : null}
            />
          )
        })}
        {drop && (
          <S.DropLine
            data-drop={drop.position}
            $top={(drop.index + (drop.position === 'after' ? 1 : 0)) * ROW_HEIGHT - (drop.position === 'inside' ? 0 : 2)}
            $height={drop.position === 'inside' ? ROW_HEIGHT : 4}
          />
        )}
      </S.Body>
      <S.Scrollbar
        ref={scrollbarRef}
        // Everything in it can be reached with the arrow keys.
        tabIndex={-1}
        role="presentation"
        onScroll={(event) => setOffset(-event.currentTarget.scrollLeft)}
      >
        <S.ScrollbarContent $width={totalWidth} />
      </S.Scrollbar>
    </S.Root>
  )
}
