import { useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import { useClickOutside } from '../../hooks/useClickOutside'
import { useDraftText } from '../../hooks/useDraftText'
import { useScrollToOption } from '../../hooks/useScrollToOption'
import { useSettings } from '../../state/settings'
import * as S from './TimePicker.styles'
import type { TimePickerProps } from './TimePicker.types'

const DAY_MINUTES = 1440
const MAX_HEIGHT = 240

/** An editable combobox: type any time, or choose a suggested one. */
export const TimePicker = ({ label, value, onChange, stepMinutes, problem }: TimePickerProps) => {
  const { timeInput } = useSettings()
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const [isOpen, setIsOpen] = useState(false)
  /** Set only by arrow keys and the pointer, so that Enter after typing uses the typed text. */
  const [active, setActive] = useState<number | null>(null)
  const draft = useDraftText({ value, onChange, format: timeInput.format, parse: timeInput.parse })
  const error = draft.error ?? problem ?? null

  const options = useMemo(
    () => Array.from({ length: Math.ceil(DAY_MINUTES / stepMinutes) }, (_, index) => index * stepMinutes),
    [stepMinutes],
  )
  const typed = timeInput.parse(draft.text)
  const nearest = Math.min(Math.round((typed.ok ? typed.value : value) / stepMinutes), options.length - 1)
  const optionId = (index: number): string => `${id}-option-${index}`

  const close = () => {
    setIsOpen(false)
    setActive(null)
  }
  useClickOutside(isOpen, rootRef, close)
  useAnchoredPosition({ open: isOpen, anchorRef: inputRef, floatingRef: listRef, maxHeight: MAX_HEIGHT })
  useScrollToOption(listRef, isOpen ? (active ?? nearest) : -1)

  const choose = (index: number) => {
    close()
    draft.reset()
    const minutes = options[index]
    if (minutes !== undefined && minutes !== value) onChange(minutes)
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      setIsOpen(true)
      setActive(active === null ? nearest : Math.max(0, Math.min(active + step, options.length - 1)))
    } else if (event.key === 'Enter') {
      // While the list is open, Enter belongs to the list and must not submit a form.
      if (isOpen) event.preventDefault()
      if (active !== null) choose(active)
      else draft.commit()
      close()
    } else if (event.key === 'Escape' && isOpen) {
      event.preventDefault()
      event.stopPropagation()
      draft.reset()
      close()
    }
  }

  return (
    <S.Root ref={rootRef}>
      <S.Label htmlFor={`${id}-input`}>{label}</S.Label>
      <S.Input
        ref={inputRef}
        id={`${id}-input`}
        type="text"
        role="combobox"
        autoComplete="off"
        aria-autocomplete="none"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}-list` : undefined}
        aria-activedescendant={active === null ? undefined : optionId(active)}
        aria-invalid={error !== null}
        aria-describedby={error === null ? undefined : `${id}-error`}
        value={draft.text}
        onChange={(event) => {
          draft.type(event.target.value)
          setActive(null)
          setIsOpen(true)
        }}
        onClick={() => setIsOpen(true)}
        onKeyDown={handleKeyDown}
        onBlur={() => {
          draft.commit()
          close()
        }}
      />
      {error !== null && <S.Error id={`${id}-error`}>{error}</S.Error>}
      {isOpen && (
        <S.List
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={label}
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((minutes, index) => (
            <S.Option
              key={minutes}
              id={optionId(index)}
              role="option"
              aria-selected={minutes === value}
              $isActive={index === active}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(index)}
            >
              {timeInput.format(minutes)}
            </S.Option>
          ))}
        </S.List>
      )}
    </S.Root>
  )
}
