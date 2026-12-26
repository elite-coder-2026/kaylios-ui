export interface Option {
  id: string
  label: string
  description?: string
  disabled?: boolean
}

export interface OptionPage {
  options: readonly Option[]
  nextCursor: string | null
}

/** `first` is resolved once options arrive, so opening with an arrow key can precede loading. */
export type ActiveOption = { kind: 'none' } | { kind: 'first' } | { kind: 'id'; id: string }

export interface ComboboxState {
  open: boolean
  /** What the user typed, or null while the input mirrors the current selection. */
  text: string | null
  active: ActiveOption
}

export type ComboboxAction =
  | { type: 'open'; active: 'none' | 'first' }
  | { type: 'close' }
  | { type: 'type'; text: string }
  | { type: 'clearQuery' }
  | { type: 'activate'; id: string }
  | { type: 'reset' }

const NO_ACTIVE: ActiveOption = { kind: 'none' }

export const initialComboboxState: ComboboxState = { open: false, text: null, active: NO_ACTIVE }

export const comboboxReducer = (state: ComboboxState, action: ComboboxAction): ComboboxState => {
  switch (action.type) {
    case 'open':
      return { ...state, open: true, active: { kind: action.active } }
    case 'close':
      return { ...state, open: false, active: NO_ACTIVE }
    case 'type':
      return { open: true, text: action.text, active: NO_ACTIVE }
    case 'clearQuery':
      return { ...state, text: '', active: NO_ACTIVE }
    case 'activate':
      return { ...state, active: { kind: 'id', id: action.id } }
    case 'reset':
      return initialComboboxState
  }
}

export type LoadStatus = 'idle' | 'loading' | 'ready' | 'error' | 'loadingMore' | 'moreError'

export interface LoadState {
  status: LoadStatus
  options: readonly Option[]
  nextCursor: string | null
}

export type LoadAction =
  | { type: 'reset' }
  | { type: 'start' }
  | { type: 'startMore' }
  | { type: 'loaded'; page: OptionPage }
  | { type: 'failed' }

export const initialLoadState: LoadState = { status: 'idle', options: [], nextCursor: null }

export const appendUnique = (
  current: readonly Option[],
  incoming: readonly Option[],
): readonly Option[] => {
  const seen = new Set(current.map((option) => option.id))
  const added = incoming.filter((option) => {
    if (seen.has(option.id)) return false
    seen.add(option.id)
    return true
  })
  return [...current, ...added]
}

export const loadReducer = (state: LoadState, action: LoadAction): LoadState => {
  switch (action.type) {
    case 'reset':
      return initialLoadState
    case 'start':
      return { ...initialLoadState, status: 'loading' }
    case 'startMore':
      return { ...state, status: 'loadingMore' }
    case 'loaded':
      return {
        status: 'ready',
        options: appendUnique(state.options, action.page.options),
        nextCursor: action.page.nextCursor,
      }
    case 'failed':
      return { ...state, status: state.status === 'loadingMore' ? 'moreError' : 'error' }
  }
}

export const findActiveIndex = (options: readonly Option[], active: ActiveOption): number => {
  if (active.kind === 'none') return -1
  return active.kind === 'first'
    ? options.findIndex((option) => !option.disabled)
    : options.findIndex((option) => option.id === active.id)
}

/** The next enabled index in a direction, or `from` when there is none. */
export const moveActive = (
  options: readonly Option[],
  from: number,
  step: 1 | -1,
  wrap: boolean,
): number => {
  const count = options.length
  const origin = from < 0 ? (step === 1 ? -1 : count) : from
  for (let distance = 1; distance <= count; distance += 1) {
    const raw = origin + distance * step
    if (!wrap && (raw < 0 || raw >= count)) return from
    const index = ((raw % count) + count) % count
    const option = options[index]
    if (option && !option.disabled) return index
  }
  return from
}

export const toggleOption = (value: readonly Option[], option: Option): readonly Option[] =>
  value.some((item) => item.id === option.id)
    ? value.filter((item) => item.id !== option.id)
    : [...value, option]

export interface TextPart {
  text: string
  start: number
  match: boolean
}

export const splitMatches = (label: string, query: string): readonly TextPart[] => {
  const needle = query.trim()
  if (needle === '') return [{ text: label, start: 0, match: false }]
  const pattern = new RegExp(`(${needle.replace(/[\\^$.*+?()[\]{}|/]/g, '\\$&')})`, 'giu')
  let start = 0
  return label
    .split(pattern)
    .map((text, index) => {
      const part = { text, start, match: index % 2 === 1 }
      start += text.length
      return part
    })
    .filter((part) => part.text !== '')
}

export const describeLoad = ({ status, options, nextCursor }: LoadState): string => {
  const count = `${options.length} ${options.length === 1 ? 'option' : 'options'}`
  switch (status) {
    case 'idle':
      return ''
    case 'loading':
      return 'Loading options'
    case 'loadingMore':
      return 'Loading more options'
    case 'error':
      return 'Options could not be loaded. Press Enter to retry.'
    case 'moreError':
      return 'More options could not be loaded.'
    case 'ready':
      if (options.length === 0) return 'No matches'
      return nextCursor === null ? `${count} available` : `${count} loaded, more available`
  }
}
