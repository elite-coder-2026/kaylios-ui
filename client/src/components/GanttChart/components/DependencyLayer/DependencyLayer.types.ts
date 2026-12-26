import type { Schedule } from '../../engine/schedule.ts'
import type { Dependency, GanttTask } from '../../engine/types.ts'
import type { LinkDraft } from '../../hooks/useLinkDraw'
import type { PreviewStore } from '../../state/previewStore'
import type { TreeRow } from '../../state/tree'
import type { TimeScale } from '../../timeline/timeScale'
import type { RenderWindow } from '../../timeline/viewport'

export interface LinksProps {
  rows: readonly TreeRow[]
  tasks: readonly GanttTask[]
  dependencies: readonly Dependency[]
  schedule: Schedule
  preview: PreviewStore
  scale: TimeScale
  window: RenderWindow
  /** The rows that are rendered: from `first` up to, but without, `end`. */
  first: number
  end: number
  canEdit: boolean
  /** The link whose editor is open. */
  openId: string | null
}

export interface DependencyLayerProps extends LinksProps {
  /** The link that is being drawn. */
  draft: LinkDraft | null
  onOpen: (id: string, at: { clientX: number; clientY: number }) => void
}
