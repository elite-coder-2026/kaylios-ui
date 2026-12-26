import { instantToAxis } from '../../core/timeAxis'
import type { AxisDay, TimeAxis } from '../../core/timeAxis'
import { useNow } from '../../hooks/useNow'
import { useSettings } from '../../state/settings'
import * as S from './TimeGrid.styles'

interface NowLineProps {
  axis: TimeAxis
  day: AxisDay
}

/** On its own so that the passing minutes render only this line. */
export const NowLine = ({ axis, day }: NowLineProps) => {
  const { timeZone } = useSettings()
  const position = instantToAxis(axis, day, useNow(), 'start', timeZone)
  if (position < 0 || position > axis.length) return null
  return <S.NowLine data-testid="now-line" aria-hidden="true" $top={(position / axis.length) * 100} />
}
