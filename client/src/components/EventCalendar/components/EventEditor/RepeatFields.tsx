import { describeMonthly } from '../../core/describeRecurrence'
import { monthlyKey, monthlyOptions } from '../../core/editorForm'
import type { RepeatValues } from '../../core/editorForm'
import type { Weekday } from '../../EventCalendar.types'
import { useSettings } from '../../state/settings'
import { DatePicker } from '../DatePicker/DatePicker'
import { Dropdown } from '../Dropdown/Dropdown'
import * as S from './EventEditor.styles'
import type { FieldGroupProps } from './EventEditor.types'
import { TextField } from './TextField'

const FREQUENCIES: { value: RepeatValues['frequency']; label: string }[] = [
  { value: 'none', label: 'Does not repeat' },
  { value: 'daily', label: 'Daily' },
  { value: 'weekly', label: 'Weekly' },
  { value: 'monthly', label: 'Monthly' },
  { value: 'yearly', label: 'Yearly' },
]
const INTERVAL_LABELS = { daily: 'Every … days', weekly: 'Every … weeks', monthly: 'Every … months', yearly: 'Every … years' }
const ENDS: { value: RepeatValues['endType']; label: string }[] = [
  { value: 'never', label: 'Never' },
  { value: 'count', label: 'After a number of times' },
  { value: 'until', label: 'On a date' },
]
const WEEKDAYS: readonly Weekday[] = [0, 1, 2, 3, 4, 5, 6]

/** Whether and how the event repeats. */
export const RepeatFields = ({ values, errors, onChange }: FieldGroupProps) => {
  const { formats, weekStartsOn } = useSettings()
  const { repeat } = values
  const change = (changes: Partial<RepeatValues>) => onChange({ repeat: { ...repeat, ...changes } })
  const weekdays = [...WEEKDAYS.slice(weekStartsOn), ...WEEKDAYS.slice(0, weekStartsOn)]
  const derived = monthlyOptions(values.startDate)
  const isDerived = derived.some((on) => monthlyKey(on) === monthlyKey(repeat.on))
  const monthly = isDerived ? derived : [repeat.on, ...derived]

  return (
    <>
      <S.Row>
        <Dropdown
          label="Repeat"
          value={repeat.frequency}
          options={FREQUENCIES}
          onChange={(frequency) => change({ frequency })}
        />
        {repeat.frequency !== 'none' && (
          <TextField
            label={INTERVAL_LABELS[repeat.frequency]}
            value={repeat.interval}
            onChange={(interval) => change({ interval })}
            problem={errors.interval}
            isNumber
          />
        )}
        {repeat.frequency === 'monthly' && (
          <Dropdown
            label="On"
            value={monthlyKey(repeat.on)}
            options={monthly.map((on) => ({ value: monthlyKey(on), label: describeMonthly(on, formats) }))}
            onChange={(key) => change({ on: monthly.find((on) => monthlyKey(on) === key) ?? repeat.on })}
          />
        )}
      </S.Row>
      {repeat.frequency === 'weekly' && (
        <S.Fieldset>
          <S.Legend>On these days</S.Legend>
          <S.Row>
            {weekdays.map((weekday, index) => (
              <S.Choice key={weekday}>
                <input
                  type="checkbox"
                  checked={repeat.weekdays.includes(weekday)}
                  // The first box stands for the group, so that focus can go to it.
                  aria-invalid={index === 0 && errors.weekdays !== undefined}
                  onChange={(event) =>
                    change({
                      weekdays: event.target.checked
                        ? [...repeat.weekdays, weekday]
                        : repeat.weekdays.filter((other) => other !== weekday),
                    })
                  }
                />
                {formats.weekday(weekday)}
              </S.Choice>
            ))}
          </S.Row>
          {errors.weekdays !== undefined && <S.Error>{errors.weekdays}</S.Error>}
        </S.Fieldset>
      )}
      {repeat.frequency !== 'none' && (
        <S.Row>
          <Dropdown label="Ends" value={repeat.endType} options={ENDS} onChange={(endType) => change({ endType })} />
          {repeat.endType === 'count' && (
            <TextField label="Times" value={repeat.count} onChange={(count) => change({ count })} problem={errors.count} isNumber />
          )}
          {repeat.endType === 'until' && (
            <DatePicker label="Last date" value={repeat.until} onChange={(until) => change({ until })} problem={errors.until} />
          )}
        </S.Row>
      )}
    </>
  )
}
