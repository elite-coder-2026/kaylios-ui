import { useMemo } from 'react'
import { changeAllDay, changeStart } from '../../core/editorForm'
import { useSettings } from '../../state/settings'
import { DatePicker } from '../DatePicker/DatePicker'
import { Dropdown } from '../Dropdown/Dropdown'
import { TimePicker } from '../TimePicker/TimePicker'
import * as S from './EventEditor.styles'
import type { FieldGroupProps } from './EventEditor.types'

const STEP_MINUTES = 15

/** When the event takes place. */
export const TimeFields = ({ values, errors, onChange }: FieldGroupProps) => {
  const { timeZone } = useSettings()
  const { isAllDay, startDate, startMinutes, endDate, endMinutes } = values
  const zones = useMemo(
    () =>
      // The platform's list leaves out some valid names, such as UTC.
      [...new Set([...Intl.supportedValuesOf('timeZone'), 'UTC', timeZone, values.timeZone])]
        .sort()
        .map((value) => ({ value, label: value.replaceAll('_', ' ') })),
    [timeZone, values.timeZone],
  )
  return (
    <>
      <S.Choice>
        <input type="checkbox" checked={isAllDay} onChange={(event) => onChange(changeAllDay(values, event.target.checked))} />
        All day
      </S.Choice>
      <S.Row>
        <DatePicker label="Start date" value={startDate} onChange={(date) => onChange(changeStart(values, { startDate: date }))} />
        {!isAllDay && (
          <TimePicker
            label="Start time"
            value={startMinutes}
            onChange={(minutes) => onChange(changeStart(values, { startMinutes: minutes }))}
            stepMinutes={STEP_MINUTES}
          />
        )}
      </S.Row>
      <S.Row>
        <DatePicker
          label="End date"
          value={endDate}
          onChange={(date) => onChange({ endDate: date })}
          problem={isAllDay ? errors.end : undefined}
        />
        {!isAllDay && (
          <TimePicker
            label="End time"
            value={endMinutes}
            onChange={(minutes) => onChange({ endMinutes: minutes })}
            stepMinutes={STEP_MINUTES}
            problem={errors.end}
          />
        )}
      </S.Row>
      {!isAllDay && (
        <Dropdown label="Time zone" value={values.timeZone} options={zones} onChange={(zone) => onChange({ timeZone: zone })} />
      )}
    </>
  )
}
