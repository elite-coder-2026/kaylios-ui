import { barAttributes } from '../../timeline/barParts'
import { LinkHandles } from '../LinkHandles/LinkHandles'
import * as S from './TaskBar.styles'
import type { TaskBarProps } from './TaskBar.types'

/** A narrower bar has its text beside it. */
const MIN_LABEL_WIDTH = 96
/** On a narrower bar, the grip for progress would leave no room to move the bar. */
const MIN_PROGRESS_WIDTH = 36

export const TaskBar = (props: TaskBarProps) => {
  const { width, progressWidth, isCritical, isSelected, hasConflict, canEdit, canLink, content } = props
  const Label = width >= MIN_LABEL_WIDTH ? S.InnerLabel : S.SideLabel
  return (
    <S.Bar {...barAttributes(props)}>
      <S.Track data-critical={isCritical} $isCritical={isCritical} $isSelected={isSelected}>
        <S.Progress data-progress $width={progressWidth} $isCritical={isCritical} />
      </S.Track>
      <Label>
        {hasConflict && <S.Conflict data-conflict>⚠ </S.Conflict>}
        {content}
      </Label>
      {canEdit && width >= MIN_PROGRESS_WIDTH && <S.ProgressGrip data-grip="progress" $left={progressWidth} />}
      {canEdit && <S.EndGrip data-grip="end" />}
      {canLink && <LinkHandles />}
    </S.Bar>
  )
}
