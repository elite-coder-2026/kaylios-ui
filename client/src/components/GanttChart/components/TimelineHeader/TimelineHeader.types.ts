import type { TimeScale } from '../../timeline/timeScale'
import type { RenderWindow } from '../../timeline/viewport'

export interface TimelineHeaderProps {
  scale: TimeScale
  window: RenderWindow
  /** The pixel at the start of the pane. */
  x: number
}
