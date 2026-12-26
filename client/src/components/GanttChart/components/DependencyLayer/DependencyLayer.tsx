import { memo, useMemo } from 'react'
import type { MouseEvent } from 'react'
import type { TaskId } from '../../engine/types.ts'
import type { LinkDraft } from '../../hooks/useLinkDraw'
import { usePreview } from '../../state/previewStore'
import { shownRows } from '../../state/tree'
import { crossesArea, drawLink, edgesOf, middleOf, routeLink, sidesOf } from '../../timeline/linkRouting'
import type { BarSide, LinkEnd } from '../../timeline/linkRouting'
import { ROW_HEIGHT } from '../../timeline/metrics'
import * as S from './DependencyLayer.styles'
import type { DependencyLayerProps, LinksProps } from './DependencyLayer.types'

/** Far places are drawn this far outside the window, because browsers cannot draw millions of pixels. */
const MARGIN = 200

interface LinkProps {
  id: string
  path: string
  isOpen: boolean
  canEdit: boolean
}

const Link = memo(({ id, path, isOpen, canEdit }: LinkProps) => (
  <g data-link-id={id}>
    {canEdit && <S.HitArea data-hit d={path} />}
    <S.Line data-line d={path} $isOpen={isOpen} />
  </g>
))

/** The links that cross the rendered area. Those of a task in a closed summary go to the summary. */
const Links = memo(({ rows, tasks, dependencies, schedule, preview, scale, window, first, end, canEdit, openId }: LinksProps) => {
  const entries = usePreview(preview)?.entries
  const placed = useMemo(() => {
    const rowOf = shownRows(tasks, rows)
    const locked = new Set(tasks.flatMap(({ id, readOnly }) => (readOnly ? [id] : [])))
    return dependencies.flatMap(({ id, fromId, toId, type }) => {
      const [from, to] = [rowOf.get(fromId), rowOf.get(toId)]
      // Both can be in the same closed summary.
      if (from === undefined || to === undefined || from === to) return []
      return [{ id, from, to, sides: sidesOf(type), isLocked: locked.has(toId) }]
    })
  }, [rows, tasks, dependencies])

  const area = { left: 0, right: window.width, top: first * ROW_HEIGHT, bottom: end * ROW_HEIGHT }
  const endAt = (row: number, side: BarSide): LinkEnd | null => {
    const task = rows[row]?.task
    const entry = task && (entries?.get(task.id) ?? schedule.tasks.get(task.id))
    if (!entry) return null
    const x = edgesOf(scale, task.kind, entry)[side] - window.from
    return { x: Math.max(-MARGIN, Math.min(x, window.width + MARGIN)), row, side }
  }
  return placed.map(({ id, from, to, sides, isLocked }) => {
    if (Math.max(from, to) < first || Math.min(from, to) >= end) return null
    const [start, finish] = [endAt(from, sides.from), endAt(to, sides.to)]
    if (!start || !finish) return null
    const points = routeLink(start, finish)
    if (!crossesArea(points, area)) return null
    const path = drawLink(points.map(({ x, y }) => ({ x, y: y - area.top })), sides.to)
    return <Link key={id} id={id} path={path} isOpen={id === openId} canEdit={canEdit && !isLocked} />
  })
})

const draftPath = (draft: LinkDraft, { rows, schedule, scale, window, first }: LinksProps): string | null => {
  const placeOf = ({ id, side }: { id: TaskId; side: BarSide }) => {
    const row = rows.findIndex(({ task }) => task.id === id)
    const task = rows[row]?.task
    const entry = schedule.tasks.get(id)
    return task && entry ? { x: edgesOf(scale, task.kind, entry)[side] - window.from, y: middleOf(row) - first * ROW_HEIGHT } : null
  }
  const from = placeOf(draft.from)
  if (!from) return null
  const to = (draft.to && placeOf(draft.to)) ?? { x: draft.at.x - window.from, y: draft.at.y - first * ROW_HEIGHT }
  return `M${from.x} ${from.y}L${to.x} ${to.y}`
}

/** All links in one SVG. For screen readers they are in the predecessors column of the task list. */
export const DependencyLayer = ({ draft, onOpen, ...links }: DependencyLayerProps) => {
  const { window, first, end } = links
  const path = draft && draftPath(draft, links)
  const handleClick = (event: MouseEvent): void => {
    const id = event.target instanceof Element ? event.target.closest<SVGElement>('[data-link-id]')?.dataset.linkId : undefined
    if (id !== undefined) onOpen(id, event)
  }
  return (
    <S.Layer
      aria-hidden="true"
      data-links
      onClick={handleClick}
      $width={window.width}
      $top={first * ROW_HEIGHT}
      $height={(end - first) * ROW_HEIGHT}
    >
      <Links {...links} />
      {draft && path && <S.Draft data-draft d={path} $isRefused={draft.refusal !== null} />}
    </S.Layer>
  )
}
