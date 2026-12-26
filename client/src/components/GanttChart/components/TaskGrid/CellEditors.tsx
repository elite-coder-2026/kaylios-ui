import { useId, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { instantToLocal, localToInstant } from '../../../EventCalendar/core/zonedTime'
import type { LocalDateTime } from '../../../EventCalendar/core/zonedTime'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import type { EpochMs } from '../../engine/instant.ts'
import { useFormats } from '../../state/ganttContext'
import { DatePicker } from '../DatePicker/DatePicker'
import { Dropdown } from '../Dropdown/Dropdown'
import { Popover } from '../Popover/Popover'
import * as S from './TaskGrid.styles'

/** Where the focus goes after an editor closes. */
export type EditorExit = 'stay' | 'next' | 'previous' | 'leave'

interface TextEditorProps {
  label: string
  initialText: string
  /** Returns what is wrong, or null when the value was saved. */
  onSave: (text: string) => string | null
  onClose: (exit: EditorExit) => void
  announce: (message: string) => void
}

/** A text field in the place of a cell. */
export const TextEditor = ({ label, initialText, onSave, onClose, announce }: TextEditorProps) => {
  const id = useId()
  const inputRef = useRef<HTMLInputElement>(null)
  const errorRef = useRef<HTMLDivElement>(null)
  const isDone = useRef(false)
  const [text, setText] = useState(initialText)
  const [error, setError] = useState<string | null>(null)
  useAnchoredPosition({ open: error !== null, anchorRef: inputRef, floatingRef: errorRef })
  useLayoutEffect(() => {
    inputRef.current?.focus({ preventScroll: true })
    inputRef.current?.select()
  }, [])

  const close = (exit: EditorExit) => {
    isDone.current = true
    onClose(exit)
  }
  const save = (exit: EditorExit) => {
    if (isDone.current) return
    const problem = text === initialText ? null : onSave(text)
    if (problem === null) {
      close(exit)
      return
    }
    setError(problem)
    announce(problem)
  }

  return (
    <>
      <S.Input
        ref={inputRef}
        type="text"
        autoComplete="off"
        aria-label={label}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : `${id}-error`}
        value={text}
        onChange={(event) => {
          setText(event.target.value)
          setError(null)
        }}
        onBlur={() => save('leave')}
        onKeyDown={(event) => {
          // The grid must not treat typing as navigation.
          event.stopPropagation()
          if (event.nativeEvent.isComposing) return
          if (event.key === 'Enter') save('stay')
          else if (event.key === 'Escape') close('stay')
          else if (event.key === 'Tab') save(event.shiftKey ? 'previous' : 'next')
          else return
          event.preventDefault()
        }}
      />
      {error !== null && (
        <S.ErrorCard ref={errorRef} id={`${id}-error`}>
          {error}
        </S.ErrorCard>
      )}
    </>
  )
}

interface DateEditorProps {
  anchor: HTMLElement
  label: string
  initial: EpochMs
  onSave: (instant: EpochMs) => string | null
  onClose: (exit: EditorExit) => void
  announce: (message: string) => void
}

/** A card with a date and a time beside a cell. */
export const DateEditor = ({ anchor, label, initial, onSave, onClose, announce }: DateEditorProps) => {
  const { timeZone } = useFormats()
  const [start] = useState(() => instantToLocal(initial, timeZone))
  const [value, setValue] = useState<LocalDateTime | null>(start)
  const [problem, setProblem] = useState<string | undefined>(undefined)
  const [showErrors, setShowErrors] = useState(false)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    event.stopPropagation()
    if (!value) {
      setShowErrors(true)
      return
    }
    const isSame = value.date === start.date && value.minutes === start.minutes
    const refusal = isSame ? null : onSave(localToInstant(value, timeZone))
    if (refusal === null) {
      onClose('stay')
      return
    }
    setProblem(refusal)
    announce(refusal)
  }

  return (
    <Popover anchor={anchor} label={label} onClose={() => onClose('leave')}>
      <S.Form onSubmit={submit}>
        <DatePicker
          label={label}
          value={start}
          problem={problem}
          showErrors={showErrors}
          onChange={(next) => {
            setValue(next)
            setProblem(undefined)
            setShowErrors(false)
          }}
        />
        <S.FormButtons>
          <S.Cancel type="button" onClick={() => onClose('stay')}>
            Cancel
          </S.Cancel>
          <S.Save type="submit">Save</S.Save>
        </S.FormButtons>
      </S.Form>
    </Popover>
  )
}

interface CompleteEditorProps {
  anchor: HTMLElement
  isComplete: boolean
  onSave: (isComplete: boolean) => void
  onClose: (exit: EditorExit) => void
}

/** Whether a milestone has been reached. */
export const CompleteEditor = ({ anchor, isComplete, onSave, onClose }: CompleteEditorProps) => (
  <Popover anchor={anchor} label="Progress" onClose={() => onClose('leave')}>
    <Dropdown
      label="Progress"
      value={isComplete ? 'complete' : 'open'}
      options={[
        { value: 'open', label: 'Not complete' },
        { value: 'complete', label: 'Complete' },
      ]}
      onChange={(value) => {
        onSave(value === 'complete')
        onClose('stay')
      }}
    />
  </Popover>
)
