import { VIEW_LABELS, VIEW_STEPS } from '../../state/selectors'
import { DatePicker } from '../DatePicker/DatePicker'
import { Dropdown } from '../Dropdown/Dropdown'
import * as S from './Toolbar.styles'
import type { ToolbarProps } from './Toolbar.types'

export const Toolbar = ({
  title,
  view,
  availableViews,
  date,
  onViewChange,
  onDateChange,
  onCreate,
  onToday,
  onNext,
  onPrevious,
}: ToolbarProps) => (
  <S.Root>
    <S.Buttons>
      <S.Button type="button" onClick={onToday}>
        Today
      </S.Button>
      <S.Button type="button" aria-label={`Previous ${VIEW_STEPS[view]}`} onClick={onPrevious}>
        <span aria-hidden="true">‹</span>
      </S.Button>
      <S.Button type="button" aria-label={`Next ${VIEW_STEPS[view]}`} onClick={onNext}>
        <span aria-hidden="true">›</span>
      </S.Button>
      {onCreate && (
        <S.Button type="button" onClick={onCreate}>
          New event
        </S.Button>
      )}
    </S.Buttons>
    <S.Title>{title}</S.Title>
    <DatePicker label="Go to date" value={date} onChange={onDateChange} />
    {availableViews.length > 1 && (
      <Dropdown
        label="View"
        value={view}
        options={availableViews.map((value) => ({ value, label: VIEW_LABELS[value] }))}
        onChange={onViewChange}
      />
    )}
  </S.Root>
)
