import { addTypedAttendee } from '../../core/editorForm'
import * as S from './EventEditor.styles'
import type { AttendeeFieldProps } from './EventEditor.types'
import { TextField } from './TextField'

/** The people invited, and a field to add more. */
export const AttendeeField = ({ values, errors, people, onChange }: AttendeeFieldProps) => {
  const { attendees, attendeeText } = values
  const add = () => {
    const next = addTypedAttendee(values, people)
    onChange({ attendees: next.attendees, attendeeText: next.attendeeText })
  }
  return (
    <S.Fieldset>
      <S.Legend>Attendees</S.Legend>
      {attendees.length > 0 && (
        <S.Attendees>
          {attendees.map(({ id, name, status }) => (
            <li key={id}>
              {name} ({status})
              <S.Button
                type="button"
                aria-label={`Remove ${name}`}
                onClick={() => onChange({ attendees: attendees.filter((attendee) => attendee.id !== id) })}
              >
                Remove
              </S.Button>
            </li>
          ))}
        </S.Attendees>
      )}
      <TextField
        label="Add a name or email"
        value={attendeeText}
        onChange={(text) => onChange({ attendeeText: text })}
        onEnter={add}
        problem={errors.attendees}
      />
      <div>
        <S.Button type="button" onClick={add}>
          Add attendee
        </S.Button>
      </div>
    </S.Fieldset>
  )
}
