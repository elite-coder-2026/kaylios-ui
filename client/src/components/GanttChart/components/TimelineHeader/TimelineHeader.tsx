import { memo, useMemo } from 'react'
import { useFormats } from '../../state/ganttContext'
import { majorUnit, unitStarts } from '../../timeline/timeScale'
import type { TimeUnit } from '../../timeline/timeScale'
import { placeSpan, windowSpan } from '../../timeline/viewport'
import type { Placed } from '../../timeline/viewport'
import * as S from './TimelineHeader.styles'
import type { TimelineHeaderProps } from './TimelineHeader.types'

interface HeaderCell extends Placed {
  start: number
  text: string
}

/** Scrolling renders these again only when the window moves. */
const MinorCells = memo(({ cells }: { cells: readonly HeaderCell[] }) =>
  cells.map(({ start, text, left, width }) => (
    <S.Cell key={start} data-unit="minor" $left={left} $width={width} $isMajor={false}>
      {text}
    </S.Cell>
  )),
)

/** Two rows of dates. The names of the bars tell screen readers the dates, so this is hidden from them. */
export const TimelineHeader = ({ scale, window, x }: TimelineHeaderProps) => {
  const { timeZone, formatUnit } = useFormats()
  const { major, minor } = useMemo(() => {
    const span = windowSpan(scale, window)
    const cellsOf = (unit: TimeUnit): HeaderCell[] => {
      const starts = unitStarts(unit, span.from, span.to, timeZone)
      return starts.slice(0, -1).map((start, index) => ({
        ...placeSpan(scale, window, start, starts[index + 1] ?? start),
        start,
        text: formatUnit(unit, scale.zoom, start),
      }))
    }
    return { major: cellsOf(majorUnit(scale.zoom)), minor: cellsOf(scale.zoom) }
  }, [scale, window, timeZone, formatUnit])

  const visibleStart = x - window.from
  return (
    <S.Root aria-hidden="true">
      <S.Row>
        <S.Track $left={-visibleStart}>
          {major.map(({ start, text, left, width }) => {
            // The unit at the edge keeps its text in view.
            const shownLeft = Math.min(Math.max(left, visibleStart), left + width)
            return (
              <S.Cell key={start} data-unit="major" $left={shownLeft} $width={left + width - shownLeft} $isMajor>
                {text}
              </S.Cell>
            )
          })}
        </S.Track>
      </S.Row>
      <S.Row>
        <S.Track $left={-visibleStart}>
          <MinorCells cells={minor} />
        </S.Track>
      </S.Row>
    </S.Root>
  )
}
