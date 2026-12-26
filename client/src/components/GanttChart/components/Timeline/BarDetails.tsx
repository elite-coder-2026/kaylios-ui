import type { ScheduledTask } from '../../engine/rollup.ts'
import type { GanttTask } from '../../engine/types.ts'
import { formatDuration } from '../../state/durationText'
import { useFormats } from '../../state/ganttContext'
import { baselineOf } from '../../timeline/viewport'
import * as S from './Timeline.styles'

interface BarDetailsProps {
  task: GanttTask
  entry: ScheduledTask
  conflicts: string
  dayMinutes: number
}

/** What the tooltip of a bar says, unless the application writes its own. */
export const BarDetails = ({ task, entry, conflicts, dayMinutes }: BarDetailsProps) => {
  const { formatDateTime, formatPercent } = useFormats()
  const { start, end, progress, isCritical, floatMinutes } = entry
  const baseline = baselineOf(task)
  return (
    <>
      <S.TooltipName>{task.name}</S.TooltipName>
      <div>{task.kind === 'milestone' ? formatDateTime(start) : `${formatDateTime(start)} – ${formatDateTime(end)}`}</div>
      {task.kind === 'milestone' ? (
        <div>{task.complete ? 'Complete' : 'Not complete'}</div>
      ) : (
        <div>{formatPercent(progress)} complete</div>
      )}
      <div>{isCritical ? 'Critical' : `Can slip ${formatDuration(floatMinutes, dayMinutes)}`}</div>
      {baseline && (
        <div>
          Baseline: {formatDateTime(baseline.from)} – {formatDateTime(baseline.to)}
        </div>
      )}
      {conflicts !== '' && <div>⚠ {conflicts}</div>}
    </>
  )
}
