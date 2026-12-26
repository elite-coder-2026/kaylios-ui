import { barAttributes } from '../../timeline/barParts'
import { LinkHandles } from '../LinkHandles/LinkHandles'
import * as S from './Milestone.styles'
import type { MilestoneProps } from './Milestone.types'

export const Milestone = ({ isComplete, ...bar }: MilestoneProps) => (
  <S.Root {...barAttributes(bar)}>
    <S.Diamond data-critical={bar.isCritical} $isCritical={bar.isCritical} $isComplete={isComplete} $isSelected={bar.isSelected} />
    <S.Label>
      {bar.hasConflict && <S.Conflict data-conflict>⚠ </S.Conflict>}
      {bar.content}
    </S.Label>
    {bar.canLink && <LinkHandles />}
  </S.Root>
)
