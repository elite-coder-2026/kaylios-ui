import { barAttributes } from '../../timeline/barParts'
import * as S from './SummaryBar.styles'
import type { SummaryBarProps } from './SummaryBar.types'

/** Spans everything inside a summary. Conflicts are shown at the tasks that have them. */
export const SummaryBar = (props: SummaryBarProps) => (
  <S.Bar {...barAttributes(props)}>
    <S.Bracket data-critical={props.isCritical} $isCritical={props.isCritical} $isSelected={props.isSelected}>
      <S.Progress data-progress $width={props.progressWidth} />
    </S.Bracket>
    <S.Label>{props.content}</S.Label>
  </S.Bar>
)
