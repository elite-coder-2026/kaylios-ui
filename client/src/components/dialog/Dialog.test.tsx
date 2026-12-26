/// <reference types="node" />
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { StrictMode, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { renderToString } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'
import type { DialogProps } from './Dialog'
import { wrapTarget } from './tabbable'

const query = (name: string) => screen.queryByRole('dialog', { name, hidden: true })
const panel = (name: string) => screen.getByRole('dialog', { name, hidden: true })
const backdropOf = (name: string): HTMLElement => {
  const element = panel(name).parentElement
  if (!element) throw new Error('No backdrop')
  return element
}
const rootOf = (name: string): Element | null => backdropOf(name).parentElement
const finishExit = (name: string) => fireEvent.animationEnd(panel(name))
const escape = () => fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' })
const pressBackdrop = (name: string) => {
  const backdrop = backdropOf(name)
  fireEvent.pointerDown(backdrop)
  fireEvent.pointerUp(backdrop)
  fireEvent.click(backdrop)
}

const Controlled = ({ children = <button type="button">Inside</button>, ...props }: Partial<DialogProps>) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>Open</button>
      <Dialog title="One" open={open} onOpenChange={setOpen} {...props}>{children}</Dialog>
    </>
  )
}

const openIt = async () => {
  const user = userEvent.setup()
  await user.click(screen.getByRole('button', { name: 'Open' }))
  return user
}

const Stack = ({ open }: { open: readonly string[] }) =>
  ['A', 'B', 'C'].map((name) => (
    <Dialog key={name} title={name} open={open.includes(name)} onOpenChange={vi.fn()}>
      <button type="button">{`In ${name}`}</button>
    </Dialog>
  ))

const removables: Element[] = []
const addToBody = (inert: string | null): HTMLElement => {
  const element = document.createElement('div')
  if (inert !== null) element.setAttribute('inert', inert)
  document.body.append(element)
  removables.push(element)
  return element
}

beforeEach(() => {
  document.documentElement.style.overflow = 'clip'
  document.body.style.paddingRight = '3px'
})

afterEach(() => {
  for (const element of removables.splice(0)) element.remove()
})

const expectUnlocked = () => {
  expect(document.documentElement.style.overflow).toBe('clip')
  expect(document.body.style.paddingRight).toBe('3px')
}

describe('stacking', () => {
  it('handles three dialogs closed out of order and restores inert and scroll styles', () => {
    const plain = addToBody(null)
    const alreadyInert = addToBody('')
    const { rerender } = render(<Stack open={['A']} />)
    rerender(<Stack open={['A', 'B']} />)
    rerender(<Stack open={['A', 'B', 'C']} />)
    const inert = (name: string) => rootOf(name)?.hasAttribute('inert')
    expect([inert('A'), inert('B'), inert('C')]).toEqual([true, true, false])
    expect(document.documentElement.style.overflow).toBe('hidden')

    rerender(<Stack open={['A', 'C']} />)
    finishExit('B')
    expect([inert('A'), inert('C'), query('B')]).toEqual([true, false, null])
    expect(document.activeElement?.textContent).toBe('In C')

    rerender(<Stack open={['C']} />)
    finishExit('A')
    expect(plain.hasAttribute('inert')).toBe(true)
    rerender(<Stack open={[]} />)
    finishExit('C')
    expect(plain.hasAttribute('inert')).toBe(false)
    expect(alreadyInert.hasAttribute('inert')).toBe(true)
    expectUnlocked()
  })

  it('makes elements added later inert too', async () => {
    render(<Stack open={['A']} />)
    const late = addToBody(null)
    await vi.waitFor(() => expect(late.hasAttribute('inert')).toBe(true))
    expect(rootOf('A')?.hasAttribute('inert')).toBe(false)
  })

  it('only closes the top dialog, and puts a nested one on top when both open at once', async () => {
    const closeOuter = vi.fn()
    const closeInner = vi.fn()
    render(
      <Dialog title="Outer" open onOpenChange={closeOuter}>
        <Dialog title="Inner" open onOpenChange={closeInner}>
          <button type="button">Deep</button>
        </Dialog>
      </Dialog>,
    )
    expect(document.activeElement?.textContent).toBe('Deep')
    escape()
    pressBackdrop('Outer')
    pressBackdrop('Inner')
    expect(closeInner.mock.calls).toEqual([[false], [false]])
    expect(closeOuter).not.toHaveBeenCalled()
  })
})

describe('closing', () => {
  it('requests closing but stays until the parent agrees', () => {
    const onOpenChange = vi.fn()
    render(<Dialog title="One" open onOpenChange={onOpenChange}>Text</Dialog>)
    escape()
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
    expect(panel('One').dataset.state).toBe('open')
  })

  it('ignores Escape and the backdrop when not dismissible', () => {
    const onOpenChange = vi.fn()
    render(<Dialog title="One" open dismissible={false} onOpenChange={onOpenChange}>Text</Dialog>)
    escape()
    pressBackdrop('One')
    expect(onOpenChange).not.toHaveBeenCalled()
    expect(screen.queryByRole('button', { name: 'Close' })).toBeNull()
  })

  it('ignores drags that start or end inside the panel', () => {
    const onOpenChange = vi.fn()
    render(<Dialog title="One" open onOpenChange={onOpenChange}>Text</Dialog>)
    const backdrop = backdropOf('One')
    fireEvent.pointerDown(panel('One'))
    fireEvent.pointerUp(backdrop)
    fireEvent.click(backdrop)
    fireEvent.pointerDown(backdrop)
    fireEvent.pointerUp(panel('One'))
    fireEvent.click(backdrop)
    expect(onOpenChange).not.toHaveBeenCalled()
    pressBackdrop('One')
    expect(onOpenChange).toHaveBeenCalledOnce()
  })

  it('ignores Escape during IME composition and when content already handled it', () => {
    const onOpenChange = vi.fn()
    render(
      <Dialog title="One" open onOpenChange={onOpenChange}>
        <input aria-label="Handled" onKeyDown={(event) => event.preventDefault()} />
        <input aria-label="Plain" />
      </Dialog>,
    )
    fireEvent.keyDown(screen.getByLabelText('Plain'), { key: 'Escape', isComposing: true })
    fireEvent.keyDown(screen.getByLabelText('Handled'), { key: 'Escape' })
    expect(onOpenChange).not.toHaveBeenCalled()
  })

  it('waits for an async guard, ignores further requests, and stays open on false', async () => {
    const onOpenChange = vi.fn()
    const answers: ((allowed: boolean) => void)[] = []
    const guard = vi.fn(() => new Promise<boolean>((resolve) => answers.push(resolve)))
    render(<Dialog title="One" open onOpenChange={onOpenChange} onBeforeClose={guard}>Text</Dialog>)
    escape()
    escape()
    pressBackdrop('One')
    expect(guard).toHaveBeenCalledOnce()
    expect(panel('One').getAttribute('aria-busy')).toBe('true')
    await act(async () => answers[0]?.(false))
    expect(panel('One').hasAttribute('aria-busy')).toBe(false)
    expect(onOpenChange).not.toHaveBeenCalled()
    escape()
    await act(async () => answers[1]?.(true))
    expect(onOpenChange).toHaveBeenCalledExactlyOnceWith(false)
  })

  it('stays open and surfaces the error when the guard rejects', async () => {
    const original = process.listeners('unhandledRejection')
    const reported = vi.fn()
    process.removeAllListeners('unhandledRejection')
    process.on('unhandledRejection', reported)
    try {
      const onOpenChange = vi.fn()
      const failure = new Error('save failed')
      render(
        <Dialog title="One" open onOpenChange={onOpenChange} onBeforeClose={async () => { throw failure }}>
          Text
        </Dialog>,
      )
      await act(async () => {
        escape()
        await new Promise((resolve) => setTimeout(resolve, 10))
      })
      expect(reported.mock.calls[0]?.[0]).toBe(failure)
      expect(onOpenChange).not.toHaveBeenCalled()
      expect(panel('One').hasAttribute('aria-busy')).toBe(false)
    } finally {
      process.removeAllListeners('unhandledRejection')
      for (const listener of original) process.on('unhandledRejection', listener)
    }
  })

  it('ignores a guard that resolves after the dialog was closed and reopened', async () => {
    const onOpenChange = vi.fn()
    let answer: (allowed: boolean) => void = () => {}
    const guard = () => new Promise<boolean>((resolve) => { answer = resolve })
    const view = (open: boolean) => (
      <Dialog title="One" open={open} onOpenChange={onOpenChange} onBeforeClose={guard}>Text</Dialog>
    )
    const { rerender } = render(view(true))
    escape()
    rerender(view(false))
    rerender(view(true))
    await act(async () => answer(true))
    expect(onOpenChange).not.toHaveBeenCalled()
  })
})

describe('exit', () => {
  it('stays mounted until its own animation ends, and can reopen meanwhile', async () => {
    render(<Controlled />)
    const user = await openIt()
    escape()
    expect(panel('One').dataset.state).toBe('closing')
    fireEvent.animationEnd(screen.getByText('Inside'))
    expect(query('One')).not.toBeNull()
    await user.click(screen.getByRole('button', { name: 'Open' }))
    expect(panel('One').dataset.state).toBe('open')
    finishExit('One')
    expect(query('One')).not.toBeNull()
    escape()
    finishExit('One')
    expect(query('One')).toBeNull()
    expectUnlocked()
  })

  it('falls back to a timer, and skips the animation under reduced motion', () => {
    vi.useFakeTimers()
    const view = (open: boolean) => <Dialog title="One" open={open} onOpenChange={vi.fn()}>Text</Dialog>
    try {
      const { rerender } = render(view(true))
      rerender(view(false))
      expect(query('One')).not.toBeNull()
      act(() => vi.advanceTimersByTime(300))
      expect(query('One')).toBeNull()
      vi.stubGlobal('matchMedia', () => ({ matches: true }))
      rerender(view(true))
      rerender(view(false))
      expect(query('One')).toBeNull()
    } finally {
      vi.unstubAllGlobals()
      vi.useRealTimers()
    }
  })
})

describe('focus', () => {
  it('focuses content first and returns to the opener, also in Strict Mode', async () => {
    render(<StrictMode><Controlled /></StrictMode>)
    await openIt()
    expect(document.activeElement?.textContent).toBe('Inside')
    escape()
    expect(document.activeElement?.textContent).toBe('Open')
    finishExit('One')
    expectUnlocked()
    expect(document.querySelectorAll('[inert]')).toHaveLength(0)
  })

  it('uses the panel when nothing is focusable, and honors both refs', async () => {
    const WithRefs = () => {
      const initial = useRef<HTMLButtonElement>(null)
      const back = useRef<HTMLButtonElement>(null)
      return (
        <>
          <button type="button" ref={back}>Back</button>
          <Controlled initialFocusRef={initial} returnFocusRef={back}>
            <button type="button">First</button>
            <button type="button" ref={initial}>Second</button>
          </Controlled>
        </>
      )
    }
    const { unmount } = render(<Controlled>Text</Controlled>)
    await openIt()
    expect(document.activeElement).toBe(panel('One'))
    unmount()
    render(<WithRefs />)
    await openIt()
    expect(document.activeElement?.textContent).toBe('Second')
    escape()
    expect(document.activeElement?.textContent).toBe('Back')
  })

  it('returns to the opener rather than body when content uses autoFocus', async () => {
    render(<Controlled><button type="button">First</button><input autoFocus aria-label="Auto" /></Controlled>)
    await openIt()
    expect(document.activeElement).toBe(screen.getByLabelText('Auto'))
    escape()
    expect(document.activeElement?.textContent).toBe('Open')
  })

  it('falls back near a removed opener, then to main', () => {
    const view = (open: boolean, extra: ReactNode) => (
      <main>
        <button type="button">Unrelated</button>
        <div>{extra}<button type="button">Neighbor</button></div>
        <Dialog title="One" open={open} onOpenChange={vi.fn()}>Text</Dialog>
      </main>
    )
    const { rerender } = render(view(false, <button key="o" type="button">Opener</button>))
    screen.getByText('Opener').focus()
    rerender(view(true, <button key="o" type="button">Opener</button>))
    rerender(view(true, null))
    rerender(view(false, null))
    expect(document.activeElement?.textContent).toBe('Neighbor')
    finishExit('One')
    screen.getByText('Neighbor').blur()
    rerender(view(true, null))
    rerender(view(false, null))
    expect(document.activeElement).toBe(screen.getByRole('main'))
  })

  it('wraps Tab around radio groups, disabled fieldsets, hidden and editable content', () => {
    render(
      <Dialog title="One" open onOpenChange={vi.fn()} dismissible={false}>
        <button type="button" hidden>Hidden</button>
        <input type="radio" name="r" aria-label="r1" />
        <input type="radio" name="r" aria-label="r2" defaultChecked />
        <fieldset disabled><button type="button">Disabled</button></fieldset>
        <div contentEditable suppressContentEditableWarning data-testid="editable">Edit</div>
        <div style={{ display: 'none' }}><button type="button">Gone</button></div>
      </Dialog>,
    )
    const checked = screen.getByLabelText('r2')
    const editable = screen.getByTestId('editable')
    expect(document.activeElement).toBe(checked)
    expect(wrapTarget(panel('One'), true)).toBe(editable)
    expect(wrapTarget(panel('One'), false)).toBeNull()
    editable.setAttribute('tabindex', '0')
    editable.focus()
    fireEvent.keyDown(editable, { key: 'Tab' })
    expect(document.activeElement).toBe(checked)
    fireEvent.keyDown(checked, { key: 'Tab', shiftKey: true })
    expect(document.activeElement).toBe(editable)
  })
})

describe('integration', () => {
  it('cleans up when unmounted while open', async () => {
    const outside = addToBody(null)
    const { unmount } = render(<StrictMode><Controlled /></StrictMode>)
    await openIt()
    expect(outside.hasAttribute('inert')).toBe(true)
    unmount()
    expect(outside.hasAttribute('inert')).toBe(false)
    expect(screen.queryAllByRole('dialog', { hidden: true })).toHaveLength(0)
    expectUnlocked()
  })

  it('does not leak events to the React tree or document listeners of the opener', async () => {
    const leaked = vi.fn()
    document.addEventListener('pointerdown', leaked)
    render(
      <div onClick={leaked} onKeyDown={leaked} onPointerDown={leaked} onSubmit={leaked}>
        <Dialog title="One" open onOpenChange={vi.fn()}>
          <form onSubmit={(event) => event.preventDefault()}><button type="submit">Send</button></form>
        </Dialog>
      </div>,
    )
    await userEvent.setup().click(screen.getByText('Send'))
    fireEvent.keyDown(screen.getByText('Send'), { key: 'a' })
    document.removeEventListener('pointerdown', leaked)
    expect(leaked).not.toHaveBeenCalled()
  })

  it('renders nothing on the server and labels itself on the client', () => {
    const view = <Dialog title="One" description="More" role="alertdialog" open onOpenChange={vi.fn()}>Text</Dialog>
    expect(renderToString(view)).toBe('')
    render(view)
    const dialog = screen.getByRole('alertdialog', { name: 'One' })
    expect(document.getElementById(dialog.getAttribute('aria-describedby') ?? '')?.textContent).toBe('More')
  })
})
