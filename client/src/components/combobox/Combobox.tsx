import { useEffect, useId, useLayoutEffect, useReducer, useRef } from 'react'
import type { FocusEvent, KeyboardEvent, PointerEvent as ReactPointerEvent } from 'react'
import { VisuallyHidden } from '../shared/styles'
import { useAnchoredPosition } from '../shared/useAnchoredPosition'
import {
  Card,
  Control,
  Description,
  ErrorText,
  IconButton,
  Input,
  Item,
  Label,
  List,
  Popup,
  RetryButton,
  StatusRow,
  Tag,
  TagLabel,
} from './Combobox.styles'
import {
  comboboxReducer,
  describeLoad,
  findActiveIndex,
  initialComboboxState,
  moveActive,
  splitMatches,
  toggleOption,
} from './comboboxModel'
import type { Option } from './comboboxModel'
import { useAsyncOptions } from './useAsyncOptions'
import type { LoadOptions } from './useAsyncOptions'

interface CommonProps {
  label: string
  loadOptions: LoadOptions
  debounceMs?: number
  disabled?: boolean
  /** External validation message. */
  error?: string
  /** When set, hidden inputs submit the selected ids with a form. */
  name?: string
}

interface SingleProps extends CommonProps {
  mode: 'single'
  value: Option | null
  onChange: (value: Option | null) => void
}

interface MultipleProps extends CommonProps {
  mode: 'multiple'
  value: readonly Option[]
  onChange: (value: readonly Option[]) => void
}

export type ComboboxProps = SingleProps | MultipleProps

const LOAD_MORE_THRESHOLD = 96
const POPUP_MAX_HEIGHT = 320

// Keeps DOM focus in the input when the pointer goes down on something else in the component.
const keepInputFocus = (event: { preventDefault: () => void }) => event.preventDefault()

const Highlighted = ({ label, query }: { label: string; query: string }) =>
  splitMatches(label, query).map(({ text, start, match }) =>
    match ? <mark key={start}>{text}</mark> : <span key={start}>{text}</span>,
  )

export const Combobox = (props: ComboboxProps) => {
  const { label, loadOptions, debounceMs = 250, disabled = false, error, name } = props
  const id = useId()
  const inputId = `${id}-input`
  const listId = `${id}-list`
  const errorId = `${id}-error`
  const rootRef = useRef<HTMLDivElement>(null)
  const controlRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const popupRef = useRef<HTMLDivElement>(null)

  const [ui, dispatch] = useReducer(comboboxReducer, initialComboboxState)
  const open = ui.open && !disabled
  const query = ui.text ?? ''
  const { state, loadMore, retry } = useAsyncOptions({ loadOptions, query, enabled: open, debounceMs })
  const { options, status } = state

  const selected: readonly Option[] =
    props.mode === 'multiple' ? props.value : props.value ? [props.value] : []
  const selectedIds = new Set(selected.map((option) => option.id))
  const inputText = ui.text ?? (props.mode === 'single' ? (props.value?.label ?? '') : '')
  const activeIndex = findActiveIndex(options, ui.active)
  const failed = status === 'error' || status === 'moreError'

  useAnchoredPosition({
    open,
    anchorRef: controlRef,
    floatingRef: popupRef,
    matchWidth: true,
    maxHeight: POPUP_MAX_HEIGHT,
  })

  const loadMoreIfNearEnd = () => {
    const popup = popupRef.current
    // A zero height means there is no layout to measure yet.
    if (!popup || popup.clientHeight === 0) return
    if (popup.scrollHeight - popup.scrollTop - popup.clientHeight < LOAD_MORE_THRESHOLD) loadMore()
  }

  // A short or fully duplicated page may leave the end in view without any scroll event.
  useEffect(() => {
    if (open && status === 'ready') loadMoreIfNearEnd()
  })

  useLayoutEffect(() => {
    const popup = popupRef.current
    const item = popup?.querySelector<HTMLElement>('[data-active="true"]')
    if (!popup || !item) return
    // scrollIntoView could also scroll the page, so only the popup is moved.
    const popupRect = popup.getBoundingClientRect()
    const itemRect = item.getBoundingClientRect()
    if (itemRect.top < popupRect.top) popup.scrollTop -= popupRect.top - itemRect.top + 4
    else if (itemRect.bottom > popupRect.bottom) {
      popup.scrollTop += itemRect.bottom - popupRect.bottom + 4
    }
  }, [activeIndex])

  useEffect(() => {
    if (!open) return
    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && rootRef.current?.contains(event.target)) return
      dispatch({ type: 'reset' })
    }
    // Capture, because a dialog around this component stops bubbling.
    document.addEventListener('pointerdown', handlePointerDown, true)
    return () => document.removeEventListener('pointerdown', handlePointerDown, true)
  }, [open])

  const pick = (option: Option) => {
    if (option.disabled) return
    if (props.mode === 'multiple') {
      props.onChange(toggleOption(props.value, option))
      return
    }
    if (props.value?.id !== option.id) props.onChange(option)
    dispatch({ type: 'reset' })
  }

  const remove = (option: Option) => {
    if (props.mode === 'multiple') props.onChange(props.value.filter((item) => item.id !== option.id))
    else props.onChange(null)
    inputRef.current?.focus()
  }

  const moveBy = (step: 1 | -1) => {
    if (!open) {
      dispatch({ type: 'open', active: 'first' })
      return
    }
    // Wrapping waits until the last page is in, so Down never skips unloaded options.
    const target = options[moveActive(options, activeIndex, step, state.nextCursor === null)]
    if (target) dispatch({ type: 'activate', id: target.id })
    if (step === 1 && activeIndex === options.length - 1) loadMore()
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    // 229 covers browsers that end composition before the final keydown.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    const input = event.currentTarget
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp':
        event.preventDefault()
        moveBy(event.key === 'ArrowDown' ? 1 : -1)
        return
      case 'Home':
      case 'End': {
        // macOS browsers scroll the page for these keys instead of moving the cursor.
        if (event.shiftKey) return
        event.preventDefault()
        const position = event.key === 'Home' ? 0 : input.value.length
        input.setSelectionRange(position, position)
        return
      }
      case 'Enter': {
        if (!open) return
        event.preventDefault()
        const option = options[activeIndex]
        if (option) pick(option)
        else if (failed) retry()
        return
      }
      case 'Escape':
        // Handled presses are prevented, so a surrounding dialog stays open.
        if (open) {
          event.preventDefault()
          dispatch({ type: 'close' })
        } else if (query !== '') {
          event.preventDefault()
          dispatch({ type: 'clearQuery' })
        }
        return
      case 'Tab':
        // Resets even when focus only moves to this component's own clear or remove button.
        dispatch({ type: 'reset' })
        return
      case 'Backspace': {
        const last = selected.at(-1)
        // Ignoring repeats stops a held key from deleting text and then every tag.
        if (props.mode === 'multiple' && input.value === '' && last && !event.repeat) remove(last)
        return
      }
    }
  }

  const handleBlur = (event: FocusEvent<HTMLDivElement>) => {
    const root = event.currentTarget
    if (event.relatedTarget instanceof Node && root.contains(event.relatedTarget)) return
    // Switching windows blurs the input but leaves it as the active element.
    if (root.contains(document.activeElement)) return
    dispatch({ type: 'reset' })
  }

  const handleControlPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.target !== event.currentTarget || disabled) return
    event.preventDefault()
    inputRef.current?.focus()
  }

  return (
    <Card ref={rootRef} onBlur={handleBlur}>
      <Label htmlFor={inputId}>{label}</Label>
      <Control
        ref={controlRef}
        data-invalid={Boolean(error)}
        data-disabled={disabled}
        onPointerDown={handleControlPointerDown}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) event.preventDefault()
        }}
      >
        {props.mode === 'multiple' &&
          selected.map((option) => (
            <Tag key={option.id}>
              <TagLabel title={option.label}>{option.label}</TagLabel>
              <IconButton
                type="button"
                aria-label={`Remove ${option.label}`}
                disabled={disabled}
                onClick={() => remove(option)}
              >
                <span aria-hidden="true">×</span>
              </IconButton>
            </Tag>
          ))}
        <Input
          ref={inputRef}
          id={inputId}
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          placeholder="Search…"
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={open && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? errorId : undefined}
          disabled={disabled}
          value={inputText}
          onChange={(event) => dispatch({ type: 'type', text: event.target.value })}
          onClick={() => {
            if (!open) dispatch({ type: 'open', active: 'none' })
          }}
          onKeyDown={handleKeyDown}
        />
        {props.mode === 'single' && props.value && (
          <IconButton
            type="button"
            aria-label={`Clear ${props.value.label}`}
            disabled={disabled}
            onClick={() => {
              if (props.value) remove(props.value)
              dispatch({ type: 'reset' })
            }}
          >
            <span aria-hidden="true">×</span>
          </IconButton>
        )}
      </Control>
      {error && <ErrorText id={errorId}>{error}</ErrorText>}
      {name &&
        selected.map((option) => (
          <input key={option.id} type="hidden" name={name} value={option.id} disabled={disabled} />
        ))}
      <VisuallyHidden role="status" aria-live="polite">
        {open ? describeLoad(state) : ''}
      </VisuallyHidden>
      {open && (
        <Popup ref={popupRef} onMouseDown={keepInputFocus} onScroll={loadMoreIfNearEnd}>
          <List
            id={listId}
            role="listbox"
            aria-label={label}
            aria-multiselectable={props.mode === 'multiple' || undefined}
            aria-busy={status === 'loading' || status === 'loadingMore'}
          >
            {options.map((option, index) => (
              <Item
                key={option.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={selectedIds.has(option.id)}
                aria-disabled={option.disabled || undefined}
                data-active={index === activeIndex}
                onClick={() => pick(option)}
              >
                <span>
                  <Highlighted label={option.label} query={query} />
                  {option.description && <Description>{option.description}</Description>}
                </span>
                {selectedIds.has(option.id) && <span aria-hidden="true">✓</span>}
              </Item>
            ))}
          </List>
          {(status === 'idle' || status === 'loading') && <StatusRow>Loading…</StatusRow>}
          {status === 'loadingMore' && <StatusRow>Loading more…</StatusRow>}
          {status === 'ready' && options.length === 0 && <StatusRow>No matches</StatusRow>}
          {failed && (
            <StatusRow>
              {status === 'error' ? 'Could not load options' : 'Could not load more'}
              {/* Enter in the input also retries, since Tab closes the list. */}
              <RetryButton type="button" tabIndex={-1} onClick={retry}>
                Retry
              </RetryButton>
            </StatusRow>
          )}
        </Popup>
      )}
    </Card>
  )
}
