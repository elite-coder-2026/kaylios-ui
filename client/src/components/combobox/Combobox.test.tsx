import { act, createEvent, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useState } from 'react'
import { describe, expect, it, vi } from 'vitest'
import { Combobox } from './Combobox'
import { splitMatches } from './comboboxModel'
import type { Option, OptionPage } from './comboboxModel'
import type { LoadOptions } from './useAsyncOptions'

const cities: readonly Option[] = [
  { id: 'aus', label: 'Austin', disabled: true },
  { id: 'bos', label: 'Boston' },
  { id: 'chi', label: 'Chicago', description: 'Illinois' },
  { id: 'dal', label: 'Dallas', disabled: true },
  { id: 'den', label: 'Denver' },
]

const search: LoadOptions = async ({ query }) => ({
  options: cities.filter((city) => city.label.toLowerCase().includes(query.toLowerCase())),
  nextCursor: null,
})

const Single = ({ load = search, initial = null, onChange }: {
  load?: LoadOptions
  initial?: Option | null
  onChange?: (value: Option | null) => void
}) => {
  const [value, setValue] = useState<Option | null>(initial)
  return (
    <Combobox
      mode="single"
      label="City"
      name="city"
      debounceMs={0}
      loadOptions={load}
      value={value}
      onChange={(next) => {
        setValue(next)
        onChange?.(next)
      }}
    />
  )
}

const Multiple = ({ load = search, initial = [] }: { load?: LoadOptions; initial?: readonly Option[] }) => {
  const [value, setValue] = useState(initial)
  return (
    <Combobox mode="multiple" label="Cities" name="city" debounceMs={0} loadOptions={load} value={value} onChange={setValue} />
  )
}

const input = () => screen.getByRole<HTMLInputElement>('combobox')
const isOpen = () => input().getAttribute('aria-expanded') === 'true'
const activeText = () => {
  const id = input().getAttribute('aria-activedescendant')
  return id === null ? null : (document.getElementById(id)?.textContent ?? null)
}
const optionNames = () => screen.queryAllByRole('option').map((option) => option.textContent)

interface Call {
  query: string
  cursor: string | null
  signal: AbortSignal
  resolve: (page: OptionPage) => void
  reject: (error: Error) => void
}

const manualLoader = () => {
  const calls: Call[] = []
  const load: LoadOptions = (args) =>
    new Promise((resolve, reject) => {
      calls.push({ ...args, resolve, reject })
    })
  const call = (index: number): Call => {
    const found = calls[index]
    if (!found) throw new Error(`No call ${index}`)
    return found
  }
  return { calls, load, call }
}

const page = (labels: readonly string[], nextCursor: string | null = null): OptionPage => ({
  options: labels.map((label) => ({ id: label, label })),
  nextCursor,
})

const settle = (action: () => void) =>
  act(async () => {
    action()
    await Promise.resolve()
  })

describe('loading', () => {
  it('ignores an earlier response that arrives after a newer one', async () => {
    const { calls, load, call } = manualLoader()
    render(<Single load={load} />)
    fireEvent.change(input(), { target: { value: 'a' } })
    await vi.waitFor(() => expect(calls).toHaveLength(1))
    fireEvent.change(input(), { target: { value: 'ab' } })
    await vi.waitFor(() => expect(calls).toHaveLength(2))
    expect(call(0).signal.aborted).toBe(true)
    await settle(() => call(1).resolve(page(['new'])))
    await settle(() => call(0).resolve(page(['old'])))
    expect(optionNames()).toEqual(['new'])
  })

  it('debounces typing into one request', () => {
    vi.useFakeTimers()
    try {
      const load = vi.fn(search)
      render(<Combobox mode="single" label="City" loadOptions={load} value={null} onChange={vi.fn()} />)
      fireEvent.change(input(), { target: { value: 'b' } })
      act(() => vi.advanceTimersByTime(200))
      fireEvent.change(input(), { target: { value: 'bo' } })
      act(() => vi.advanceTimersByTime(249))
      expect(load).not.toHaveBeenCalled()
      act(() => vi.advanceTimersByTime(1))
      expect(load.mock.calls.map(([args]) => args.query)).toEqual(['bo'])
    } finally {
      vi.useRealTimers()
    }
  })

  it('aborts on close and on unmount', async () => {
    const { calls, load, call } = manualLoader()
    const { unmount } = render(<StrictMode><Single load={load} /></StrictMode>)
    fireEvent.click(input())
    await vi.waitFor(() => expect(calls).toHaveLength(1))
    fireEvent.keyDown(input(), { key: 'Escape' })
    expect(call(0).signal.aborted).toBe(true)
    await settle(() => call(0).reject(new DOMException('Aborted', 'AbortError')))
    expect(screen.queryByText('Could not load options')).toBeNull()
    fireEvent.click(input())
    await vi.waitFor(() => expect(calls).toHaveLength(2))
    unmount()
    expect(call(1).signal.aborted).toBe(true)
  })

  it('shows failure and retries from the button and from Enter', async () => {
    const { calls, load, call } = manualLoader()
    render(<Single load={load} />)
    fireEvent.click(input())
    expect(screen.getByRole('status').textContent).toBe('Loading options')
    await vi.waitFor(() => expect(calls).toHaveLength(1))
    await settle(() => call(0).reject(new Error('offline')))
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(calls).toHaveLength(2)
    await settle(() => call(1).reject(new Error('offline')))
    fireEvent.keyDown(input(), { key: 'Enter' })
    expect(calls).toHaveLength(3)
    await settle(() => call(2).resolve(page([])))
    expect(screen.getByRole('status').textContent).toBe('No matches')
  })

  it('pages without repeating a cursor or an option, and retries a failed page', async () => {
    const { calls, load, call } = manualLoader()
    render(<Single load={load} />)
    fireEvent.click(input())
    await vi.waitFor(() => expect(calls).toHaveLength(1))
    await settle(() => call(0).resolve(page(['a', 'b'], 'p2')))
    const popup = screen.getByRole('listbox').parentElement
    if (!popup) throw new Error('No popup')
    const scrollTop = vi.spyOn(popup, 'scrollTop', 'get').mockReturnValue(0)
    vi.spyOn(popup, 'clientHeight', 'get').mockReturnValue(100)
    vi.spyOn(popup, 'scrollHeight', 'get').mockReturnValue(1000)
    fireEvent.scroll(popup)
    expect(calls).toHaveLength(1)
    scrollTop.mockReturnValue(880)
    fireEvent.scroll(popup)
    fireEvent.scroll(popup)
    expect(calls.map((item) => item.cursor)).toEqual([null, 'p2'])
    expect(screen.getByRole('status').textContent).toBe('Loading more options')
    await settle(() => call(1).reject(new Error('offline')))
    expect(optionNames()).toEqual(['a', 'b'])
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await settle(() => call(2).resolve(page(['b', 'c', 'c'], 'p2')))
    fireEvent.scroll(popup)
    expect(calls).toHaveLength(3)
    expect(optionNames()).toEqual(['a', 'b', 'c'])
  })
})

describe('single mode', () => {
  it('opens with arrows, skips disabled options, wraps and picks with Enter', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<Single onChange={onChange} />)
    await user.click(input())
    await user.keyboard('{Escape}{ArrowDown}')
    await screen.findAllByRole('option')
    expect(activeText()).toBe('Boston')
    await user.keyboard('{ArrowDown}{ArrowDown}')
    expect(activeText()).toBe('Denver')
    await user.keyboard('{ArrowDown}')
    expect(activeText()).toBe('Boston')
    await user.keyboard('{ArrowUp}')
    expect(activeText()).toBe('Denver')
    await user.keyboard('{Enter}')
    expect(onChange).toHaveBeenCalledExactlyOnceWith(cities[4])
    expect([isOpen(), input().value, document.activeElement]).toEqual([false, 'Denver', input()])
    await user.keyboard('{ArrowUp}')
    expect(isOpen()).toBe(true)
  })

  it('restores the label when focus leaves or the pointer goes down outside', async () => {
    const user = userEvent.setup()
    const boston = cities[1] ?? null
    render(<><Single initial={boston} /><button type="button">After</button></>)
    await user.click(input())
    await user.clear(input())
    await user.type(input(), 'chi')
    await screen.findByRole('option')
    await user.tab()
    expect([isOpen(), input().value]).toEqual([false, 'Boston'])
    await user.click(input())
    await user.type(input(), 'x')
    fireEvent.pointerDown(document.body)
    expect([isOpen(), input().value]).toEqual([false, 'Boston'])
  })

  it('Tab closes without selecting', async () => {
    const user = userEvent.setup()
    const onChange = vi.fn()
    render(<><Single onChange={onChange} /><button type="button">After</button></>)
    await user.click(input())
    await screen.findAllByRole('option')
    await user.keyboard('{ArrowDown}{Tab}')
    expect(isOpen()).toBe(false)
    expect(onChange).not.toHaveBeenCalled()
    expect(document.activeElement?.textContent).toBe('After')
  })

  it('Escape closes, then clears the query, then is left alone', async () => {
    const user = userEvent.setup()
    render(<Single />)
    await user.type(input(), 'chi')
    await user.keyboard('{Escape}')
    expect([isOpen(), input().value]).toEqual([false, 'chi'])
    await user.keyboard('{Escape}')
    expect(input().value).toBe('')
    expect(fireEvent.keyDown(input(), { key: 'Escape' })).toBe(true)
  })

  it('Home and End move the text cursor', async () => {
    const user = userEvent.setup()
    render(<Single />)
    await user.type(input(), 'chi')
    await user.keyboard('{Home}')
    expect(input().selectionStart).toBe(0)
    await user.keyboard('{End}')
    expect(input().selectionStart).toBe(3)
  })

  it('ignores Enter and arrows during IME composition', async () => {
    const onChange = vi.fn()
    render(<Single onChange={onChange} />)
    fireEvent.keyDown(input(), { key: 'ArrowDown', isComposing: true })
    expect(isOpen()).toBe(false)
    fireEvent.keyDown(input(), { key: 'ArrowDown' })
    await screen.findAllByRole('option')
    fireEvent.keyDown(input(), { key: 'ArrowDown', isComposing: true })
    fireEvent.keyDown(input(), { key: 'Enter', keyCode: 229 })
    expect(activeText()).toBe('Boston')
    expect(onChange).not.toHaveBeenCalled()
  })

  it('selects on click without blurring, ignores disabled options and can be cleared', async () => {
    const user = userEvent.setup()
    render(<Single />)
    await user.click(input())
    await user.click(await screen.findByRole('option', { name: 'Austin' }))
    expect(isOpen()).toBe(true)
    const option = screen.getByRole('option', { name: 'Boston' })
    const down = createEvent.mouseDown(option)
    fireEvent(option, down)
    expect(down.defaultPrevented).toBe(true)
    await user.click(option)
    expect([input().value, document.activeElement]).toEqual(['Boston', input()])
    await user.click(screen.getByRole('button', { name: 'Clear Boston' }))
    expect([input().value, document.activeElement]).toEqual(['', input()])
  })
})

describe('multiple mode', () => {
  it('keeps the list open, toggles by id, and removes tags', async () => {
    const user = userEvent.setup()
    // Same id, different object.
    render(<Multiple initial={[{ id: 'chi', label: 'Chicago' }]} />)
    await user.click(input())
    const chicago = await screen.findByRole('option', { name: /Chicago/ })
    expect(chicago.getAttribute('aria-selected')).toBe('true')
    await user.click(screen.getByRole('option', { name: 'Boston' }))
    expect(isOpen()).toBe(true)
    await user.click(chicago)
    expect(screen.queryByRole('button', { name: 'Remove Chicago' })).toBeNull()
    await user.click(screen.getByRole('option', { name: 'Denver' }))
    await user.click(screen.getByRole('button', { name: 'Remove Boston' }))
    expect(document.activeElement).toBe(input())
    await user.keyboard('{Backspace}')
    expect(screen.queryAllByRole('button')).toHaveLength(0)
  })
})

describe('forms', () => {
  it('submits ids, and Enter does not submit while the list is open', async () => {
    const user = userEvent.setup()
    const submitted: FormDataEntryValue[][] = []
    render(
      <form
        onSubmit={(event) => {
          event.preventDefault()
          submitted.push(new FormData(event.currentTarget).getAll('city'))
        }}
      >
        <Multiple initial={cities.slice(1, 3)} />
        <button type="submit">Save</button>
      </form>,
    )
    await user.click(input())
    await screen.findAllByRole('option')
    await user.keyboard('{Enter}')
    expect(submitted).toEqual([])
    await user.keyboard('{Escape}{Enter}')
    expect(submitted).toEqual([['bos', 'chi']])
  })

  it('exposes the error and the disabled state', () => {
    render(
      <Combobox mode="single" label="City" error="Pick a city" disabled loadOptions={search} value={null} onChange={vi.fn()} />,
    )
    const describedBy = input().getAttribute('aria-describedby')
    expect(document.getElementById(describedBy ?? '')?.textContent).toBe('Pick a city')
    expect(input().getAttribute('aria-invalid')).toBe('true')
    fireEvent.click(input())
    expect(isOpen()).toBe(false)
  })
})

it('splits matches literally and keeps the original text', () => {
  expect(splitMatches('C++ (c++)', 'c++').map((part) => [part.text, part.match])).toEqual([
    ['C++', true],
    [' (', false],
    ['c++', true],
    [')', false],
  ])
})
