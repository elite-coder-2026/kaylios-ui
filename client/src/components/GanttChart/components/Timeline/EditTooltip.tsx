import { useState } from 'react'
import { useFormats } from '../../state/ganttContext'
import { usePreview } from '../../state/previewStore'
import type { PreviewStore } from '../../state/previewStore'
import type { TreeRow } from '../../state/tree'
import type { Schedule } from '../../engine/schedule.ts'
import { ROW_HEIGHT } from '../../timeline/metrics'
import type { TimeScale } from '../../timeline/timeScale'
import type { RenderWindow } from '../../timeline/viewport'
import { Tooltip } from '../Tooltip/Tooltip'
import * as S from './Timeline.styles'

interface EditTooltipProps {
  preview: PreviewStore
  rows: readonly TreeRow[]
  schedule: Schedule | null
  scale: TimeScale
  window: RenderWindow
  /** The pixel at the start of the pane. */
  x: number
  paneWidth: number
}

/** Says beside a bar what an edit in progress would do. Follows the preview on its own, so that the timeline need not. */
export const EditTooltip = ({ preview, rows, schedule, scale, window, x, paneWidth }: EditTooltipProps) => {
  const { formatDateTime, formatPercent } = useFormats()
  const [anchor, setAnchor] = useState<HTMLDivElement | null>(null)
  const current = usePreview(preview)
  const index = rows.findIndex(({ task }) => task.id === current?.taskId)
  const task = rows[index]?.task
  const committed = task && schedule?.tasks.get(task.id)
  if (!current || !task || !committed) return null
  const { start, end, progress } = current.entries.get(task.id) ?? committed
  const { otherCount, notes, refusal } = current
  const from = Math.min(Math.max(scale.toX(start), x), x + paneWidth)
  const to = Math.min(Math.max(scale.toX(end), x), x + paneWidth)
  return (
    <>
      <S.TooltipAnchor ref={setAnchor} $left={from - window.from} $width={to - from} $top={index * ROW_HEIGHT} />
      {anchor && (
        <Tooltip key={`${from} ${to} ${x}`} anchor={anchor}>
          <S.TooltipName>{task.name}</S.TooltipName>
          <div>{task.kind === 'milestone' ? formatDateTime(start) : `${formatDateTime(start)} – ${formatDateTime(end)}`}</div>
          {progress !== committed.progress && <div>{formatPercent(progress)} complete</div>}
          {otherCount > 0 && <div>{otherCount === 1 ? '1 other task moves' : `${otherCount} other tasks move`}</div>}
          {notes.map((note) => (
            <div key={note}>{note}</div>
          ))}
          {refusal !== null && <S.Refusal>⚠ {refusal}</S.Refusal>}
        </Tooltip>
      )}
    </>
  )
}
