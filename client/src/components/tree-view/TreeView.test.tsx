import { act, fireEvent, render, screen } from '@testing-library/react'
import { StrictMode, useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  addChildren,
  buildStore,
  emptyCheckState,
  flattenVisible,
  normalizeCheckState,
  toggleCheck,
  triStateOf,
} from './treeModel'
import type { CheckState, TreeNode } from './treeModel'
import { TreeView } from './TreeView'
import type { LoadChildren } from './useTreeLoader'

const leaf = (id: string, extra: Partial<TreeNode> = {}): TreeNode => ({
  id,
  label: id,
  hasChildren: false,
  ...extra,
})
const branch = (id: string, children?: readonly TreeNode[], extra: Partial<TreeNode> = {}): TreeNode => ({
  id,
  label: id,
  hasChildren: true,
  ...(children && { children }),
  ...extra,
})
const rules = (checked: readonly string[], unchecked: readonly string[] = []): CheckState => ({
  checked: new Set(checked),
  unchecked: new Set(unchecked),
})

describe('check rules', () => {
  it('covers children loaded after their parent was checked', () => {
    const before = buildStore([branch('p')])
    const state = toggleCheck(before, emptyCheckState, 'p')
    expect(state).toEqual(rules(['p']))
    const after = addChildren(before, 'p', [leaf('a'), leaf('b'), leaf('c')])
    expect(triStateOf(after, state, 'b')).toBe('checked')
    const partial = toggleCheck(after, state, 'b')
    expect(triStateOf(after, partial, 'p')).toBe('mixed')
    expect(['a', 'b', 'c'].map((id) => triStateOf(after, partial, id))).toEqual(['checked', 'unchecked', 'checked'])
    expect(toggleCheck(after, partial, 'b')).toEqual(rules(['p']))
  })

  it('keeps an unloaded branch checked when its sibling is unchecked', () => {
    const store = buildStore([branch('p', [branch('lazy'), leaf('a'), leaf('b'), leaf('c')])])
    const state = toggleCheck(store, toggleCheck(store, emptyCheckState, 'p'), 'a')
    expect(state).toEqual(rules(['p'], ['a']))
    const loaded = addChildren(store, 'lazy', [leaf('deep')])
    expect(triStateOf(loaded, state, 'deep')).toBe('checked')
  })

  it('collapses to one rule even for a single child', () => {
    const store = buildStore([branch('p', [leaf('a')])])
    expect(toggleCheck(store, emptyCheckState, 'a')).toEqual(rules(['p']))
  })

  it('reaches the same state for the same selection by any path', () => {
    const store = buildStore([branch('p', [branch('q', [leaf('a'), leaf('b')]), leaf('c')]), leaf('d')])
    const ids = ['p', 'q', 'a', 'b', 'c', 'd']
    const leaves = ['a', 'b', 'c', 'd']
    const seen = new Map<string, CheckState>()
    const queue: CheckState[] = [emptyCheckState]
    for (let state = queue.pop(); state; state = queue.pop()) {
      const current = state
      const selection = leaves.map((id) => triStateOf(store, current, id)).join()
      const known = seen.get(selection)
      expect(current).toEqual(known ?? current)
      expect(normalizeCheckState(store, current)).toEqual(current)
      if (known) continue
      seen.set(selection, current)
      queue.push(...ids.map((id) => toggleCheck(store, current, id)))
    }
    expect(seen.size).toBe(2 ** leaves.length)
    expect(normalizeCheckState(store, rules(['p', 'a', 'd'], ['q', 'b']))).toEqual(
      normalizeCheckState(store, rules(['a', 'c', 'd'])),
    )
  })

  it('preserves disabled descendants and shows them in the parent', () => {
    const store = buildStore([
      branch('p', [leaf('a'), leaf('off', { disabled: true }), branch('offBranch', [leaf('x')], { disabled: true })]),
    ])
    const on = toggleCheck(store, emptyCheckState, 'p')
    expect(['a', 'off', 'x', 'p'].map((id) => triStateOf(store, on, id))).toEqual(['checked', 'unchecked', 'unchecked', 'mixed'])
    // Everything that can change is checked, so the next toggle unchecks.
    expect(toggleCheck(store, on, 'p')).toEqual(emptyCheckState)
    const kept = toggleCheck(store, rules(['off']), 'p')
    expect(triStateOf(store, toggleCheck(store, kept, 'p'), 'off')).toBe('checked')
    expect(toggleCheck(store, on, 'off')).toBe(on)
  })

  it('keeps rules for nodes that are not loaded', () => {
    const store = buildStore([leaf('a')])
    expect(toggleCheck(store, rules(['later'], ['other']), 'a')).toEqual(rules(['a', 'later'], ['other']))
  })
})

describe('structure', () => {
  it('names the id in duplicate and cycle errors', () => {
    expect(() => buildStore([leaf('a'), leaf('a')])).toThrow('Duplicate node id "a"')
    const store = buildStore([branch('a', [branch('b')])])
    expect(() => addChildren(store, 'b', [leaf('a')])).toThrow('Cycle: node "a" is inside itself')
    const children: TreeNode[] = []
    const loop = branch('loop', children)
    children.push(loop)
    expect(() => buildStore([loop])).toThrow('Cycle: node "loop" is inside itself')
  })

  it('handles a tree 10,000 levels deep', () => {
    let node = leaf('n0')
    for (let depth = 1; depth < 10_000; depth += 1) node = branch(`n${depth}`, [node])
    const store = buildStore([node])
    const state = toggleCheck(store, emptyCheckState, 'n0')
    expect(state).toEqual(rules(['n9999']))
    expect(triStateOf(store, state, 'n5000')).toBe('checked')
    expect(flattenVisible(store, new Set(store.nodes.keys()), new Map())).toHaveLength(10_000)
  })
})

const neverLoad: LoadChildren = () => new Promise(() => {})

interface HarnessProps {
  roots: readonly TreeNode[]
  load?: LoadChildren
  onActivate?: (id: string) => void
  height?: number
}

const Harness = ({ roots, load = neverLoad, onActivate = () => {}, height = 320 }: HarnessProps) => {
  const [checked, setChecked] = useState(emptyCheckState)
  return (
    <TreeView
      label="Files"
      roots={roots}
      loadChildren={load}
      checked={checked}
      onCheckedChange={setChecked}
      onActivate={onActivate}
      height={height}
    />
  )
}

const tree = () => screen.getByRole('tree')
const press = (...keys: string[]) => {
  for (const key of keys) fireEvent.keyDown(tree(), { key })
}
const activeItem = () => document.getElementById(tree().getAttribute('aria-activedescendant') ?? '')
const active = () => activeItem()?.getAttribute('aria-label')
const names = () => screen.getAllByRole('treeitem').map((item) => item.getAttribute('aria-label'))
const item = (name: string) => screen.getByRole('treeitem', { name })

const sample = [branch('docs', [leaf('alpha'), branch('nested', [leaf('beta')])]), leaf('zeta')]

afterEach(() => {
  vi.useRealTimers()
})

describe('keyboard', () => {
  it('moves, expands and collapses', () => {
    render(<Harness roots={sample} />)
    expect(active()).toBe('docs')
    press('ArrowRight')
    expect(names()).toEqual(['docs', 'alpha', 'nested', 'zeta'])
    expect(active()).toBe('docs')
    press('ArrowRight')
    expect(active()).toBe('alpha')
    press('ArrowRight')
    expect(active()).toBe('alpha')
    press('End')
    expect(active()).toBe('zeta')
    press('ArrowDown')
    expect(active()).toBe('zeta')
    press('ArrowUp')
    expect(active()).toBe('nested')
    press('ArrowLeft')
    expect(active()).toBe('docs')
    press('ArrowLeft')
    expect(names()).toEqual(['docs', 'zeta'])
    press('End', 'Home')
    expect(active()).toBe('docs')
  })

  it('toggles with Space and activates with Enter', () => {
    const onActivate = vi.fn()
    render(<Harness roots={sample} onActivate={onActivate} />)
    press('ArrowRight', 'ArrowRight', ' ', 'Enter')
    expect(item('alpha').getAttribute('aria-checked')).toBe('true')
    expect(item('docs').getAttribute('aria-checked')).toBe('mixed')
    expect(onActivate).toHaveBeenCalledExactlyOnceWith('alpha')
  })

  it('jumps by typed prefix and resets after 500ms', () => {
    vi.useFakeTimers()
    render(<Harness roots={['Apple', 'Banana', 'Blueberry', 'Cherry'].map((id) => leaf(id))} />)
    press('b')
    expect(active()).toBe('Banana')
    press('l')
    expect(active()).toBe('Blueberry')
    vi.advanceTimersByTime(500)
    press('c')
    expect(active()).toBe('Cherry')
    vi.advanceTimersByTime(500)
    press('b', 'b')
    expect(active()).toBe('Blueberry')
  })

  it('moves focus to a branch that collapses around it', () => {
    render(<Harness roots={sample} />)
    press('ArrowRight', 'ArrowDown', 'ArrowDown', 'ArrowRight', 'ArrowRight')
    expect(active()).toBe('beta')
    const twisty = item('docs').querySelector('[data-part="twisty"]')
    if (!twisty) throw new Error('No twisty')
    fireEvent.click(twisty)
    // Clicking also activates the row, so check through a re-expand that focus stays put.
    expect(active()).toBe('docs')
    fireEvent.click(twisty)
    expect(active()).toBe('docs')
  })
})

describe('loading', () => {
  const settle = () => act(async () => { await Promise.resolve() })

  it('loads once, caches, and exposes busy and position attributes', async () => {
    const load = vi.fn<LoadChildren>(async () => [leaf('one'), leaf('two')])
    render(<Harness roots={[branch('p')]} load={load} />)
    press('ArrowRight')
    expect(item('p').getAttribute('aria-busy')).toBe('true')
    expect(names()).toEqual(['p', 'Loading…'])
    await settle()
    expect(item('p').hasAttribute('aria-busy')).toBe(false)
    const two = item('two')
    expect(['aria-level', 'aria-posinset', 'aria-setsize'].map((name) => two.getAttribute(name))).toEqual(['2', '2', '2'])
    press('ArrowLeft', 'ArrowRight')
    expect(names()).toEqual(['p', 'one', 'two'])
    expect(load).toHaveBeenCalledOnce()
  })

  it('aborts on collapse, ignores the late result and starts again', async () => {
    const resolvers: ((children: readonly TreeNode[]) => void)[] = []
    const signals: AbortSignal[] = []
    const load: LoadChildren = ({ signal }) => {
      signals.push(signal)
      return new Promise((resolve) => resolvers.push(resolve))
    }
    const { unmount } = render(<StrictMode><Harness roots={[branch('p')]} load={load} /></StrictMode>)
    press('ArrowRight', 'ArrowLeft')
    expect(signals[0]?.aborted).toBe(true)
    press('ArrowRight')
    resolvers[0]?.([leaf('stale')])
    await settle()
    expect(names()).toEqual(['p', 'Loading…'])
    unmount()
    expect(signals[1]?.aborted).toBe(true)
  })

  it('shows failure, retries from the keyboard and the button, then shows empty', async () => {
    const load = vi.fn<LoadChildren>()
      .mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce([leaf('p')])
      .mockResolvedValueOnce([])
    render(<Harness roots={[branch('p')]} load={load} />)
    press('ArrowRight')
    await settle()
    press('ArrowDown')
    expect(active()).toBe('Could not load this branch. Press Enter to retry.')
    press('Enter')
    await settle()
    expect(active()).toBe('Cycle: node "p" is inside itself. Press Enter to retry.')
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    await settle()
    expect(names()).toEqual(['p', 'Empty'])
    expect(document.activeElement).toBe(tree())
  })

  it('reports invalid roots in the card', () => {
    render(<Harness roots={[leaf('a'), leaf('a')]} />)
    expect(screen.getByRole('alert').textContent).toBe('Duplicate node id "a"')
  })
})

describe('virtualization', () => {
  const many = Array.from({ length: 50_000 }, (_, index) => leaf(`row ${index}`))

  it('mounts only visible rows, plus the active one when scrolled away', () => {
    render(<Harness roots={many} />)
    expect(names().length).toBeLessThan(30)
    tree().scrollTop = 32 * 1000
    fireEvent.scroll(tree())
    expect(names()).toContain('row 1000')
    expect(active()).toBe('row 0')
    press('End')
    expect(active()).toBe('row 49999')
    expect(names().length).toBeLessThan(30)
  })

  it('changes only the toggled row', async () => {
    render(<Harness roots={many} />)
    const changed = new Set<Node | null>()
    const observer = new MutationObserver((records) => {
      for (const { target } of records) {
        const element = target instanceof Element ? target : target.parentElement
        changed.add(element?.closest('[data-key]') ?? null)
      }
    })
    observer.observe(tree(), { subtree: true, attributes: true, childList: true, characterData: true })
    press(' ')
    await Promise.resolve()
    observer.disconnect()
    expect([...changed]).toEqual([item('row 0')])
  })
})
