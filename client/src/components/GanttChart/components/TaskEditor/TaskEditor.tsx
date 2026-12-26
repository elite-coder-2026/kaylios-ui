import { useEffect, useId, useRef, useState } from 'react'
import { instantToLocal, localToInstant } from '../../../EventCalendar/core/zonedTime'
import type { LocalDateTime } from '../../../EventCalendar/core/zonedTime'
import { parseInstant, toIsoInstant } from '../../engine/instant.ts'
import type { Constraint, GanttTask, Scheduling } from '../../engine/types.ts'
import type { ColumnField } from '../../GanttChart.types'
import { setComplete } from '../../state/commands'
import type { Command } from '../../state/commands'
import { formatDuration } from '../../state/durationText'
import { editTask, setKind, setMeta, setScheduling } from '../../state/editTask'
import { DatePicker } from '../DatePicker/DatePicker'
import { Dropdown } from '../Dropdown/Dropdown'
import type { DropdownOption } from '../Dropdown/Dropdown.types'
import { Modal } from '../Modal/Modal'
import { cellText, editText, parseCell } from '../TaskGrid/cells'
import * as S from './TaskEditor.styles'
import type { TaskEditorProps } from './TaskEditor.types'
import { TextField } from './TextField'

type Kind = GanttTask['kind']
type Rule = 'none' | Constraint['type'] | 'manual'
type TextName = 'name' | 'duration' | 'progress' | 'predecessors' | 'assignees'

const KINDS: readonly DropdownOption<Kind>[] = [
  { value: 'task', label: 'Task' },
  { value: 'milestone', label: 'Milestone' },
  { value: 'summary', label: 'Summary' },
]
const RULES: readonly DropdownOption<Rule>[] = [
  { value: 'none', label: 'As early as possible' },
  { value: 'startNoEarlierThan', label: 'Start no earlier than' },
  { value: 'finishNoLaterThan', label: 'Finish no later than' },
  { value: 'mustStartOn', label: 'Must start on' },
  { value: 'manual', label: 'Manual: keep my date' },
]
const COMPLETE: readonly DropdownOption<'open' | 'complete'>[] = [
  { value: 'open', label: 'Not complete' },
  { value: 'complete', label: 'Complete' },
]

const readScheduling = (task: GanttTask): { rule: Rule; date: string | null } => {
  if (task.kind === 'summary') return { rule: 'none', date: null }
  const { scheduling } = task
  if (scheduling.mode === 'manual') return { rule: 'manual', date: scheduling.start }
  return { rule: scheduling.constraint?.type ?? 'none', date: scheduling.constraint?.date ?? null }
}
const writeScheduling = (rule: Rule, date: string): Scheduling =>
  rule === 'manual' ? { mode: 'manual', start: date } : rule === 'none' ? { mode: 'auto' } : { mode: 'auto', constraint: { type: rule, date } }

/** Everything about one task in one dialog. Saves only what the user changed, as one step to undo. */
export const TaskEditor = ({ task, schedule, conflicts, hasChildren, source, renderEditorFields, onSave, onClose }: TaskEditorProps) => {
  const { formats, dayMinutes } = source
  const formId = useId()
  const formRef = useRef<HTMLFormElement>(null)

  // What the dialog opened with. Changes by others in the meantime are kept, unless the same field was edited.
  const [initial] = useState(() => {
    const { rule, date } = readScheduling(task)
    const instant = date === null ? null : parseInstant(date)
    return {
      kind: task.kind,
      texts: {
        name: task.name,
        duration: task.kind === 'task' ? editText('duration', task, source) : formatDuration(dayMinutes, dayMinutes),
        progress: task.kind === 'task' ? editText('progress', task, source) : task.kind === 'milestone' && task.complete ? '100' : '0',
        predecessors: cellText('predecessors', task, undefined, source),
        assignees: cellText('assignees', task, undefined, source),
      } satisfies Record<TextName, string>,
      complete: (task.kind === 'milestone' && task.complete) || (task.kind === 'task' && task.progress === 100) ? ('complete' as const) : ('open' as const),
      rule,
      date: instant === null ? null : instantToLocal(instant, formats.timeZone),
      meta: task.meta,
    }
  })
  const [kind, setNewKind] = useState<Kind>(initial.kind)
  const [texts, setTexts] = useState<Record<TextName, string>>(initial.texts)
  const [complete, setNewComplete] = useState(initial.complete)
  const [rule, setRule] = useState<Rule>(initial.rule)
  /** What the date fields begin with. */
  const [startsWith, setStartsWith] = useState<LocalDateTime | null>(initial.date)
  /** Null while the fields hold something that is not a date. */
  const [date, setDate] = useState<LocalDateTime | null>(initial.date)
  const [meta, setNewMeta] = useState<unknown>(initial.meta)

  const [problems, setProblems] = useState<Partial<Record<TextName | 'date', string>>>({})
  const [refusal, setRefusal] = useState<string | null>(null)
  // A new object for each attempt, so that the focus goes to the problem every time.
  const [attempt, setAttempt] = useState<object | null>(null)
  useEffect(() => {
    if (attempt) formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus()
  }, [attempt])

  const change = (name: TextName, value: string): void => {
    setTexts((old) => ({ ...old, [name]: value }))
    setProblems((old) => ({ ...old, [name]: undefined }))
    setRefusal(null)
  }
  /** The date that a rule starts with: its own, or where the task is now. */
  const dateFor = (next: Rule): LocalDateTime | null => {
    if (next === 'none') return null
    if (next === initial.rule && initial.date) return initial.date
    const now = next === 'finishNoLaterThan' ? schedule?.end : schedule?.start
    return now === undefined ? instantToLocal(Date.now(), formats.timeZone) : instantToLocal(now, formats.timeZone)
  }

  const save = (): void => {
    const found: typeof problems = {}
    const commands: Command[] = kind === task.kind ? [] : [setKind(task.id, kind)]
    const read = (name: TextName, field: ColumnField): void => {
      if (texts[name] === initial.texts[name]) return
      const parsed = parseCell(field, task, texts[name], source)
      if (parsed.ok) commands.push(parsed.value)
      else found[name] = parsed.message
    }
    if (texts.name.trim() === '') found.name = 'A task needs a name.'
    else read('name', 'name')
    if (kind === 'task') {
      read('duration', 'duration')
      read('progress', 'progress')
      read('assignees', 'assignees')
    }
    if (kind === 'milestone' && complete !== initial.complete) commands.push(setComplete(task.id, complete === 'complete'))
    if (kind !== 'summary') {
      const isSameDate = date?.date === initial.date?.date && date?.minutes === initial.date?.minutes
      if (rule !== 'none' && !date) found.date = 'Enter a date and a time.'
      else if (rule !== initial.rule || !isSameDate) {
        commands.push(setScheduling(task.id, writeScheduling(rule, date ? toIsoInstant(localToInstant(date, formats.timeZone)) : '')))
      }
      read('predecessors', 'predecessors')
    }
    if (meta !== initial.meta) commands.push(setMeta(task.id, meta))

    setProblems(found)
    setAttempt({})
    if (Object.keys(found).length > 0) return
    const reason = commands.length === 0 ? null : onSave(editTask(task.id, commands))
    if (reason === null) onClose()
    else setRefusal(reason)
  }

  const field = (name: TextName, label: string, hint?: string) => (
    <TextField label={label} value={texts[name]} problem={problems[name]} hint={hint} onChange={(value) => change(name, value)} />
  )
  return (
    <Modal
      title={`Edit ${task.name}`}
      size="large"
      onClose={onClose}
      footer={
        <>
          <S.Cancel type="button" onClick={onClose}>
            Cancel
          </S.Cancel>
          <S.Save type="submit" form={formId}>
            Save
          </S.Save>
        </>
      }
    >
      <S.Form
        ref={formRef}
        id={formId}
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          save()
        }}
      >
        {schedule && (
          <S.Dates>
            {task.kind === 'milestone'
              ? formats.formatDateTime(schedule.start)
              : `${formats.formatDateTime(schedule.start)} – ${formats.formatDateTime(schedule.end)}`}
            {schedule.isCritical && ', critical'}
          </S.Dates>
        )}
        {conflicts !== '' && <S.Conflict>⚠ {conflicts}</S.Conflict>}
        {field('name', 'Name')}
        {!hasChildren && (
          <Dropdown
            label="Kind"
            value={kind}
            options={KINDS}
            onChange={(next) => {
              setNewKind(next)
              setRefusal(null)
            }}
          />
        )}
        {kind === 'task' && (
          <S.Pair>
            {field('duration', 'Duration', 'Such as 2d, 4h or 1d 4h.')}
            {field('progress', 'Progress in percent')}
          </S.Pair>
        )}
        {kind === 'milestone' && <Dropdown label="Progress" value={complete} options={COMPLETE} onChange={setNewComplete} />}
        {kind !== 'summary' && (
          <>
            <Dropdown
              label="Schedule"
              value={rule}
              options={RULES}
              onChange={(next) => {
                setRule(next)
                const first = dateFor(next)
                setStartsWith(first)
                setDate(first)
                setProblems((old) => ({ ...old, date: undefined }))
                setRefusal(null)
              }}
            />
            {startsWith && (
              <DatePicker
                key={rule}
                label="Date"
                value={startsWith}
                problem={problems.date}
                showErrors={problems.date !== undefined}
                onChange={(next) => {
                  setDate(next)
                  setProblems((old) => ({ ...old, date: undefined }))
                  setRefusal(null)
                }}
              />
            )}
            {field('predecessors', 'Predecessors', 'Row numbers, such as 4FS+2d, 7SS.')}
          </>
        )}
        {kind === 'task' && field('assignees', 'Assignees', 'Names with commas between them.')}
        {renderEditorFields?.({ task, meta, onMetaChange: setNewMeta })}
        {refusal !== null && <S.Problem role="alert">{refusal}</S.Problem>}
      </S.Form>
    </Modal>
  )
}
