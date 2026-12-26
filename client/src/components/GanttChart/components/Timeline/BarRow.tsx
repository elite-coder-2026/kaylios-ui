import { memo } from 'react'
import type { ScheduledTask } from '../../engine/rollup.ts'
import type { GanttTask } from '../../engine/types.ts'
import { describeBar } from '../../state/describe'
import { useFormats } from '../../state/ganttContext'
import { usePreviewEntry } from '../../state/previewStore'
import type { PreviewStore } from '../../state/previewStore'
import type { BarProps } from '../../timeline/barParts'
import { MIN_BAR_WIDTH, ROW_HEIGHT } from '../../timeline/metrics'
import type { TimeScale } from '../../timeline/timeScale'
import { baselineOf, placeSpan } from '../../timeline/viewport'
import type { RenderWindow } from '../../timeline/viewport'
import { Milestone } from '../Milestone/Milestone'
import { SummaryBar } from '../SummaryBar/SummaryBar'
import { TaskBar } from '../TaskBar/TaskBar'
import type { BarOptions } from './Timeline.types'
import * as S from './Timeline.styles'

export interface BarRowProps extends BarOptions {
  task: GanttTask
  entry: ScheduledTask
  index: number
  scale: TimeScale
  window: RenderWindow
  /** What is wrong with the dates, one sentence for each conflict. */
  conflicts: string
  isSelected: boolean
  isTabStop: boolean
  canEdit: boolean
  preview: PreviewStore
}

/** The bar and the baseline of one task. Renders only when what it shows changes. */
export const BarRow = memo(
  ({
    task,
    entry: committed,
    index,
    scale,
    window,
    conflicts,
    isSelected,
    isTabStop,
    canEdit,
    preview,
    showCriticalPath,
    showBaselines,
    renderBarContent,
  }: BarRowProps) => {
    const formats = useFormats()
    const entry = usePreviewEntry(preview, task.id) ?? committed
    const { start, end, progress } = entry
    const placed = placeSpan(scale, window, start, end, task.kind === 'milestone' ? 0 : MIN_BAR_WIDTH)
    const doneTo = start + ((end - start) * progress) / 100
    const bar: BarProps = {
      ...placed,
      taskId: task.id,
      label: describeBar(task, entry, conflicts, formats),
      // Both are cut off at the same edges.
      progressWidth: placeSpan(scale, window, start, doneTo).width,
      isCritical: showCriticalPath && entry.isCritical,
      hasConflict: conflicts !== '',
      isSelected,
      isTabStop,
      canEdit: canEdit && !task.readOnly,
      // A link belongs to the task at its end, so a locked task can still be where it begins.
      canLink: canEdit && task.kind !== 'summary',
      content: renderBarContent ? renderBarContent({ task, schedule: entry }) : task.name,
    }
    const baseline = showBaselines ? baselineOf(task) : null
    const placedBaseline = baseline && placeSpan(scale, window, baseline.from, baseline.to, MIN_BAR_WIDTH)
    return (
      <S.BarRow $top={index * ROW_HEIGHT}>
        {placedBaseline && placedBaseline.width > 0 && (
          <S.Baseline data-baseline={task.id} $left={placedBaseline.left} $width={placedBaseline.width} />
        )}
        {task.kind === 'task' && <TaskBar {...bar} />}
        {task.kind === 'summary' && <SummaryBar {...bar} />}
        {task.kind === 'milestone' && <Milestone {...bar} isComplete={task.complete} />}
      </S.BarRow>
    )
  },
)
