import { useEffect, useId, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { addTypedAttendee, isDirty, validateEditor } from '../../core/editorForm'
import type { EditorValues } from '../../core/editorForm'
import { ConfirmDialog } from '../ConfirmDialog/ConfirmDialog'
import { ConflictList } from '../ConflictList/ConflictList'
import { Modal } from '../Modal/Modal'
import { AttendeeField } from './AttendeeField'
import { ColorField } from './ColorField'
import * as S from './EventEditor.styles'
import type { EventEditorProps, FieldGroupProps } from './EventEditor.types'
import { RepeatFields } from './RepeatFields'
import { TextField } from './TextField'
import { TimeFields } from './TimeFields'

/** Creates or changes an event. Nothing is saved before the form is submitted. */
export const EventEditor = <TMeta,>({
  event,
  initial,
  resources,
  people,
  limits,
  problem,
  isGone,
  conflictsOf,
  onSubmit,
  onClose,
  renderEditorFields,
}: EventEditorProps<TMeta>) => {
  const id = useId()
  const formRef = useRef<HTMLFormElement>(null)
  const problemRef = useRef<HTMLParagraphElement>(null)
  const [values, setValues] = useState<EditorValues<TMeta>>(initial)
  /** Problems are shown from the first attempt to save, and then go away as they are fixed. */
  const [attempts, setAttempts] = useState(0)
  const [isDiscarding, setIsDiscarding] = useState(false)

  const found = validateEditor(values, initial, people, limits)
  const errors = attempts > 0 ? found : {}
  const conflicts = useMemo(() => conflictsOf(values), [conflictsOf, values])

  useEffect(() => {
    if (attempts > 0) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempts])
  useEffect(() => {
    if (problem || isGone) problemRef.current?.focus()
  }, [problem, isGone])

  const handleSubmit = (submit: FormEvent) => {
    submit.preventDefault()
    // A date or time that could not be read is reported by its own field, and has no value here.
    const hasUnreadable = formRef.current?.querySelector('[aria-invalid="true"]') !== null
    if (Object.keys(found).length > 0 || hasUnreadable) setAttempts(attempts + 1)
    else if (!isGone) onSubmit(addTypedAttendee(values, people))
  }
  const requestClose = () => {
    if (isDirty(values, initial)) setIsDiscarding(true)
    else onClose()
  }

  const onChange: FieldGroupProps['onChange'] = (changes) => setValues((current) => ({ ...current, ...changes, meta: current.meta }))
  const group = { values, errors, onChange }
  const message = isGone ? 'This event was deleted, so it can no longer be saved.' : problem?.message

  return (
    <Modal
      title={event ? 'Edit event' : 'New event'}
      size="large"
      onClose={requestClose}
      footer={
        <>
          <S.Button type="button" onClick={requestClose}>
            Cancel
          </S.Button>
          <S.Save type="submit" form={`${id}-form`} disabled={isGone}>
            Save
          </S.Save>
        </>
      }
    >
      <S.Form ref={formRef} id={`${id}-form`} noValidate onSubmit={handleSubmit}>
        {message !== undefined && (
          <S.Problem ref={problemRef} tabIndex={-1}>
            {message}
          </S.Problem>
        )}
        <TextField label="Title" value={values.title} onChange={(title) => onChange({ title })} problem={errors.title} />
        <TimeFields {...group} />
        <ConflictList conflicts={conflicts} resources={resources} />
        <RepeatFields {...group} />
        <TextField label="Location" value={values.location} onChange={(location) => onChange({ location })} />
        {resources.length > 0 && (
          <S.Fieldset>
            <S.Legend>Resources</S.Legend>
            <S.Row>
              {resources.map((resource) => (
                <S.Choice key={resource.id}>
                  <input
                    type="checkbox"
                    checked={values.resourceIds.includes(resource.id)}
                    onChange={({ target }) =>
                      onChange({
                        resourceIds: target.checked
                          ? [...values.resourceIds, resource.id]
                          : values.resourceIds.filter((other) => other !== resource.id),
                      })
                    }
                  />
                  {resource.name}
                </S.Choice>
              ))}
            </S.Row>
          </S.Fieldset>
        )}
        <AttendeeField {...group} people={people} />
        <ColorField {...group} />
        <TextField
          label="Description"
          value={values.description}
          onChange={(description) => onChange({ description })}
          isMultiline
        />
        {renderEditorFields?.({
          event,
          meta: values.meta,
          onMetaChange: (meta) => setValues((current) => ({ ...current, meta })),
        })}
      </S.Form>
      {isDiscarding && (
        <ConfirmDialog
          title="Discard changes?"
          message="Your changes to this event have not been saved."
          confirmLabel="Discard"
          cancelLabel="Keep editing"
          onConfirm={onClose}
          onCancel={() => setIsDiscarding(false)}
        />
      )}
    </Modal>
  )
}
