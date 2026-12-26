import { useMemo, useState } from 'react'
import type { TimeSpan } from '../engine/calendar.ts'
import type { EpochMs } from '../engine/instant.ts'
import { pxPerMs } from '../timeline/timeScale'
import type { TimeScale, ZoomLevel } from '../timeline/timeScale'
import { clampX, fitScale, LEAD, zoomToShow } from '../timeline/viewport'

interface View {
  zoom: ZoomLevel
  /** The date at the start of the pane. A date, so that it stays put when the timeline grows. Null until something moves it. */
  start: EpochMs | null
  /** Dates outside the tasks that were asked for. The timeline includes them. */
  reach: TimeSpan | null
  /** Where the pane has to start at a zoom level that was asked for, but is not set yet. */
  pending: { zoom: ZoomLevel; start: EpochMs } | null
}

export interface TimelineView {
  scale: TimeScale
  /** The pixel at the start of the pane. */
  x: number
  scrollTo: (x: number) => void
  /** Changes the zoom level around a point, in pixels from the start of the pane. */
  zoomAround: (zoom: ZoomLevel, offset: number) => void
  showDate: (instant: EpochMs) => void
  /** Scrolls only when a part of the span is out of view. */
  showSpan: (span: TimeSpan) => void
  fit: (span: TimeSpan) => void
}

/** Which dates the timeline shows. `extent` covers all tasks. */
export const useTimelineView = (
  zoom: ZoomLevel,
  onZoom: (zoom: ZoomLevel) => void,
  extent: TimeSpan,
  paneWidth: number,
): TimelineView => {
  const [view, setView] = useState<View>({ zoom, start: null, reach: null, pending: null })
  const factor = pxPerMs(view.zoom)
  const { from, to } = extent
  const scale = useMemo(() => fitScale(view.zoom, { from, to }, view.reach, paneWidth), [view.zoom, view.reach, from, to, paneWidth])
  const x = clampX(scale.toX(view.start ?? from - LEAD / factor), scale, paneWidth)

  const startAt = (level: ZoomLevel, start: EpochMs): View => ({
    zoom: level,
    start,
    reach: { from: start, to: start + paneWidth / pxPerMs(level) },
    pending: null,
  })
  // The application may own the zoom level. Without a point of its own, a change keeps the centre in place.
  if (view.zoom !== zoom) {
    const centre = scale.toInstant(x + paneWidth / 2)
    const start = view.pending?.zoom === zoom ? view.pending.start : centre - paneWidth / 2 / pxPerMs(zoom)
    setView(startAt(zoom, start))
  }

  const show = (level: ZoomLevel, start: EpochMs): void => {
    if (level === view.zoom) {
      setView(startAt(level, start))
      return
    }
    setView({ ...view, pending: { zoom: level, start } })
    onZoom(level)
  }
  return {
    scale,
    x,
    scrollTo: (next) => setView({ ...view, start: scale.toInstant(clampX(next, scale, paneWidth)), pending: null }),
    zoomAround: (level, offset) => show(level, scale.toInstant(x + offset) - offset / pxPerMs(level)),
    showDate: (instant) => show(view.zoom, instant - paneWidth / 2 / factor),
    showSpan: (span) => {
      const start = scale.toX(span.from)
      const end = scale.toX(span.to)
      if (start >= x && end <= x + paneWidth) return
      const lead = Math.max(LEAD, (paneWidth - (end - start)) / 2)
      show(view.zoom, span.from - lead / factor)
    },
    fit: (span) => {
      const level = zoomToShow(span, paneWidth)
      const lead = Math.max(LEAD, (paneWidth - (span.to - span.from) * pxPerMs(level)) / 2)
      show(level, span.from - lead / pxPerMs(level))
    },
  }
}
