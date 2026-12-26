import { memo } from 'react'
import type { ReactNode } from 'react'
import type { ScheduledTask } from '../../engine/rollup.ts'
import type { GanttColumn } from '../../GanttChart.types'
import type { TreeRow } from '../../state/tree'
import { NUMBER_COLUMN_WIDTH, ROW_HEIGHT } from '../../timeline/metrics'
import { cellText, editorOf } from './cells'
import type { CellSource } from './cells'
import * as S from './TaskGrid.styles'

export interface TaskRowProps {
  row: TreeRow
  index: number
  schedule: ScheduledTask | undefined
  /** What is wrong with the dates, one sentence for each conflict. */
  conflicts: string
  source: CellSource
  columns: readonly (GanttColumn & { width: number })[]
  isOpen: boolean
  isSelected: boolean
  canEdit: boolean
  /** The column of the cell that Tab leads to, when it is in this row. */
  tabColumn: string | null
  /** The editor of one of the cells. */
  editing: { columnId: string; editor: ReactNode } | null
}

/** One task. The grid handles all events, so that rows render only when what they show changes. */
export const TaskRow = memo(
  ({ row, index, schedule, conflicts, source, columns, isOpen, isSelected, canEdit, tabColumn, editing }: TaskRowProps) => {
    const { task, level, number, position, siblingCount, hasChildren } = row
    return (
      <S.Row
        role="row"
        aria-level={level}
        aria-posinset={position}
        aria-setsize={siblingCount}
        aria-expanded={hasChildren ? isOpen : undefined}
        // The header is the first row.
        aria-rowindex={index + 2}
        aria-selected={isSelected}
        data-task={task.id}
        $top={index * ROW_HEIGHT}
        $isSelected={isSelected}
        $isSummary={task.kind === 'summary'}
      >
        <S.NumberCell role="rowheader" aria-colindex={1} data-handle $width={NUMBER_COLUMN_WIDTH} $canDrag={canEdit}>
          {number}
        </S.NumberCell>
        {columns.map(({ id, field, width, renderCell }, column) => {
          const text = cellText(field, task, schedule, source)
          const content = renderCell ? renderCell({ task, schedule, rowNumber: number, text }) : text
          return (
            <S.Cell
              key={id}
              role="gridcell"
              aria-colindex={column + 2}
              aria-readonly={!canEdit || task.readOnly === true || editorOf(field, task) === null}
              tabIndex={id === tabColumn ? 0 : -1}
              data-column={id}
              $width={width}
            >
              {field === 'name' && (
                <>
                  <S.Indent $level={level} />
                  <S.Toggle aria-hidden="true" data-toggle $isOpen={isOpen} $isHidden={!hasChildren} />
                </>
              )}
              <S.Text>{content}</S.Text>
              {field === 'name' && conflicts !== '' && (
                <S.Conflict title={conflicts}>
                  <span aria-hidden="true">⚠</span>
                  <S.Hidden>Conflict: {conflicts}</S.Hidden>
                </S.Conflict>
              )}
              {editing?.columnId === id && editing.editor}
            </S.Cell>
          )
        })}
      </S.Row>
    )
  },
)
