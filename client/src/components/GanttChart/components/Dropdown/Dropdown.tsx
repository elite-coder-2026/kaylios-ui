import { useEffect, useId, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import { findTypeaheadMatch } from '../../../EventCalendar/core/typeahead'
import { useClickOutside } from '../../../EventCalendar/hooks/useClickOutside'
import { useScrollToOption } from '../../../EventCalendar/hooks/useScrollToOption'
import * as S from './Dropdown.styles'
import type { DropdownProps } from './Dropdown.types'

const TYPEAHEAD_MS = 500
const PAGE = 10
const MAX_HEIGHT = 320

/** A select-only combobox. Focus stays on the trigger, which points at the active option. */
export const Dropdown = <T extends string>({ label, value, options, onChange }: DropdownProps<T>) => {
  const id = useId()
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef<{ text: string; timer: ReturnType<typeof setTimeout> | undefined }>({
    text: '',
    timer: undefined,
  })
  /** The active option while open, or null while closed. */
  const [active, setActive] = useState<number | null>(null)
  const isOpen = active !== null
  const selectedIndex = options.findIndex((option) => option.value === value)
  const optionId = (index: number): string => `${id}-option-${index}`

  const close = () => setActive(null)
  useClickOutside(isOpen, rootRef, close)
  useAnchoredPosition({ open: isOpen, anchorRef: triggerRef, floatingRef: listRef, maxHeight: MAX_HEIGHT })
  useScrollToOption(listRef, active ?? -1)
  useEffect(() => {
    const pending = typed.current
    return () => clearTimeout(pending.timer)
  }, [])

  const choose = (index: number) => {
    close()
    const option = options[index]
    if (option && option.value !== value) onChange(option.value)
  }

  const typeAhead = (character: string) => {
    const pending = typed.current
    clearTimeout(pending.timer)
    pending.text += character
    pending.timer = setTimeout(() => {
      pending.text = ''
    }, TYPEAHEAD_MS)
    const from = active ?? selectedIndex
    const match = findTypeaheadMatch(options.map((option) => option.label), pending.text, from)
    setActive(match ?? Math.max(from, 0))
  }

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.ctrlKey || event.metaKey || event.nativeEvent.isComposing) return
    const isTyping = typed.current.text !== ''
    if (event.key.length === 1 && !event.altKey && (event.key !== ' ' || isTyping)) {
      event.preventDefault()
      typeAhead(event.key)
      return
    }
    const last = options.length - 1
    const moveTo = (index: number) => {
      event.preventDefault()
      setActive(Math.max(0, Math.min(index, last)))
    }
    if (active === null) {
      if (['ArrowDown', 'ArrowUp', 'Enter', ' '].includes(event.key)) moveTo(selectedIndex)
      else if (event.key === 'Home') moveTo(0)
      else if (event.key === 'End') moveTo(last)
      return
    }
    switch (event.key) {
      case 'ArrowDown':
        moveTo(active + 1)
        break
      case 'ArrowUp':
        if (event.altKey) {
          event.preventDefault()
          choose(active)
        } else {
          moveTo(active - 1)
        }
        break
      case 'PageDown':
        moveTo(active + PAGE)
        break
      case 'PageUp':
        moveTo(active - PAGE)
        break
      case 'Home':
        moveTo(0)
        break
      case 'End':
        moveTo(last)
        break
      case 'Enter':
      case ' ':
        event.preventDefault()
        choose(active)
        break
      case 'Tab':
        choose(active)
        break
      case 'Escape':
        // Closes only this layer, and not a dialog or popover around it.
        event.preventDefault()
        event.stopPropagation()
        close()
        break
    }
  }

  return (
    <S.Root ref={rootRef}>
      <S.Label id={`${id}-label`}>{label}</S.Label>
      <S.Trigger
        ref={triggerRef}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? `${id}-list` : undefined}
        aria-activedescendant={active === null ? undefined : optionId(active)}
        aria-labelledby={`${id}-label ${id}-value`}
        onClick={() => setActive(isOpen ? null : Math.max(0, selectedIndex))}
        onKeyDown={handleKeyDown}
        onBlur={close}
      >
        <span id={`${id}-value`}>{options[selectedIndex]?.label ?? 'Choose'}</span>
        <S.Arrow aria-hidden="true">▾</S.Arrow>
      </S.Trigger>
      {isOpen && (
        <S.List
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-labelledby={`${id}-label`}
          // Keeps focus on the trigger when an option or the scrollbar is pressed.
          onMouseDown={(event) => event.preventDefault()}
        >
          {options.map((option, index) => (
            <S.Option
              key={option.value}
              id={optionId(index)}
              role="option"
              aria-selected={index === selectedIndex}
              $isActive={index === active}
              onPointerMove={() => setActive(index)}
              onClick={() => choose(index)}
            >
              {option.label}
            </S.Option>
          ))}
        </S.List>
      )}
    </S.Root>
  )
}
