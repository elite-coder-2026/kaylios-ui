import { memo, useId, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent, MouseEvent } from 'react'
import {
  Card,
  Checkbox,
  ErrorMessage,
  Label,
  RetryButton,
  Row,
  Sizer,
  Spinner,
  StatusLabel,
  Title,
  Twisty,
  Viewport,
} from './TreeView.styles'
import {
  findByPrefix,
  flattenVisible,
  isRowInside,
  nodeKey,
  rowParentId,
  summarizeChecks,
  toggleCheck,
  triStateAt,
} from './treeModel'
import type { CheckState, StoredNode, TreeNode, TreeRow, TriState } from './treeModel'
import { useTreeLoader } from './useTreeLoader'
import type { LoadChildren } from './useTreeLoader'

export interface TreeViewProps {
  label: string
  /** Keep this array stable. A new one replaces the tree and discards loaded branches. */
  roots: readonly TreeNode[]
  loadChildren: LoadChildren
  checked: CheckState
  onCheckedChange: (next: CheckState) => void
  onActivate?: (id: string) => void
  height: number
  rowHeight?: number
}

const OVERSCAN = 6
const TYPEAHEAD_RESET_MS = 500
const INDENT = 20

const checkMarks: Record<TriState, string> = { checked: '✓', mixed: '–', unchecked: '' }

interface RowLayout {
  domId: string
  rowKey: string
  top: number
  height: number
  active: boolean
}

const rowStyle = (top: number, height: number, level: number) => ({
  height,
  transform: `translateY(${top}px)`,
  // Capped, so labels stay visible in very deep trees and narrow containers.
  paddingInlineStart: `min(${(level - 1) * INDENT}px, 45%)`,
})

interface NodeRowProps extends RowLayout {
  node: StoredNode
  expanded: boolean
  loading: boolean
  state: TriState
}

// Rows take no callbacks. The tree handles their events, so only changed rows render again.
const NodeRow = memo(
  ({ domId, rowKey, top, height, active, node, expanded, loading, state }: NodeRowProps) => (
    <Row
      id={domId}
      role="treeitem"
      aria-label={node.label}
      aria-level={node.level}
      aria-posinset={node.position}
      aria-setsize={node.siblingCount}
      aria-expanded={node.isBranch ? expanded : undefined}
      aria-checked={state === 'mixed' ? 'mixed' : state === 'checked'}
      aria-busy={loading || undefined}
      aria-disabled={node.disabled || undefined}
      data-key={rowKey}
      data-active={active}
      style={rowStyle(top, height, node.level)}
    >
      <Twisty aria-hidden="true" data-part={node.isBranch ? 'twisty' : undefined} data-expanded={expanded}>
        {node.isBranch && <span>▶</span>}
      </Twisty>
      <Checkbox aria-hidden="true" data-part="checkbox" data-state={state}>
        {checkMarks[state]}
      </Checkbox>
      <Label title={node.label}>{node.label}</Label>
    </Row>
  ),
)
NodeRow.displayName = 'NodeRow'

const statusText = (row: Exclude<TreeRow, { kind: 'node' }>): string => {
  if (row.kind === 'error') return row.message
  return row.kind === 'empty' ? 'Empty' : 'Loading…'
}

const StatusRow = ({
  row,
  domId,
  rowKey,
  top,
  height,
  active,
}: RowLayout & { row: Exclude<TreeRow, { kind: 'node' }> }) => {
  const text = statusText(row)
  const level = row.parent.level + 1
  return (
    <Row
      id={domId}
      role="treeitem"
      aria-label={row.kind === 'error' ? `${text}. Press Enter to retry.` : text}
      aria-level={level}
      aria-posinset={1}
      aria-setsize={1}
      data-key={rowKey}
      data-active={active}
      style={rowStyle(top, height, level)}
    >
      <Twisty aria-hidden="true">{row.kind === 'loading' && <Spinner />}</Twisty>
      <StatusLabel title={text} data-error={row.kind === 'error'}>
        {text}
      </StatusLabel>
      {row.kind === 'error' && (
        <RetryButton type="button" tabIndex={-1} data-part="retry">
          Retry
        </RetryButton>
      )}
    </Row>
  )
}

export const TreeView = ({
  label,
  roots,
  loadChildren,
  checked,
  onCheckedChange,
  onActivate,
  height,
  rowHeight = 32,
}: TreeViewProps) => {
  const id = useId()
  const viewportRef = useRef<HTMLDivElement>(null)
  const typedRef = useRef({ text: '', time: 0 })
  const { store, error, statuses, load, cancel } = useTreeLoader(roots, loadChildren)
  const [expanded, setExpanded] = useState<ReadonlySet<string>>(new Set())
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const [scrolledRow, setScrolledRow] = useState(0)

  const [knownRoots, setKnownRoots] = useState(roots)
  if (knownRoots !== roots) {
    setKnownRoots(roots)
    setExpanded(new Set())
    setActiveKey(null)
  }

  const rows = useMemo(() => flattenVisible(store, expanded, statuses), [store, expanded, statuses])
  const summary = useMemo(() => summarizeChecks(store, checked), [store, checked])

  const activeIndex = useMemo(() => {
    const index = rows.findIndex((row) => row.key === activeKey)
    if (index >= 0 || activeKey === null) return Math.max(index, 0)
    // A loading or error row disappears once its branch loads, so its branch takes over.
    const parentKey = activeKey.replace(/^status:/, 'node:')
    return Math.max(rows.findIndex((row) => row.key === parentKey), 0)
  }, [rows, activeKey])
  const activeRow = rows[activeIndex]

  const pageRows = Math.ceil(height / rowHeight)
  const firstVisible = Math.min(scrolledRow, Math.max(0, rows.length - pageRows))
  const from = Math.max(0, firstVisible - OVERSCAN)
  const to = Math.min(rows.length, firstVisible + pageRows + 1 + OVERSCAN)
  const mounted = Array.from({ length: to - from }, (_, offset) => from + offset)
  // aria-activedescendant needs the active row in the document even when it is scrolled away.
  if (activeRow && activeIndex < from) mounted.unshift(activeIndex)
  else if (activeRow && activeIndex >= to) mounted.push(activeIndex)

  const domIdOf = (key: string): string => `${id}-${encodeURIComponent(key)}`

  const syncScroll = () => {
    if (viewportRef.current) setScrolledRow(Math.floor(viewportRef.current.scrollTop / rowHeight))
  }

  const moveTo = (index: number) => {
    const row = rows[index]
    const viewport = viewportRef.current
    if (!row || !viewport) return
    setActiveKey(row.key)
    const top = index * rowHeight
    const visibleHeight = viewport.clientHeight || height
    if (top < viewport.scrollTop) viewport.scrollTop = top
    else if (top + rowHeight > viewport.scrollTop + visibleHeight) {
      viewport.scrollTop = top + rowHeight - visibleHeight
    }
    syncScroll()
  }

  const expand = (node: StoredNode) => {
    setExpanded(new Set(expanded).add(node.id))
    if (!node.childIds) load(node.id)
  }

  const collapse = (node: StoredNode) => {
    const next = new Set(expanded)
    next.delete(node.id)
    setExpanded(next)
    if (!node.childIds) cancel(node.id)
    if (activeRow && isRowInside(store, activeRow, node.id)) {
      moveTo(rows.findIndex((row) => row.key === nodeKey(node.id)))
    }
  }

  const toggleExpanded = (node: StoredNode) => {
    if (!node.isBranch) return
    if (expanded.has(node.id)) collapse(node)
    else expand(node)
  }

  const toggleChecked = (node: StoredNode) => {
    const next = toggleCheck(store, checked, node.id)
    if (next !== checked) onCheckedChange(next)
  }

  const activate = (row: TreeRow) => {
    if (row.kind === 'error') load(row.parent.id)
    else if (row.kind === 'node' && !row.node.disabled) onActivate?.(row.node.id)
  }

  const typeAhead = (character: string) => {
    const now = Date.now()
    const { text, time } = typedRef.current
    const typed = now - time < TYPEAHEAD_RESET_MS ? text + character : character
    typedRef.current = { text: typed, time: now }
    const match = findByPrefix(rows, activeIndex, typed)
    if (match >= 0) moveTo(match)
  }

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!activeRow || event.ctrlKey || event.metaKey || event.altKey || event.nativeEvent.isComposing) return
    const node = activeRow.kind === 'node' ? activeRow.node : null
    switch (event.key) {
      case 'ArrowDown':
        moveTo(activeIndex + 1)
        break
      case 'ArrowUp':
        moveTo(activeIndex - 1)
        break
      case 'Home':
        moveTo(0)
        break
      case 'End':
        moveTo(rows.length - 1)
        break
      case 'ArrowRight':
        if (node?.isBranch) {
          if (expanded.has(node.id)) moveTo(activeIndex + 1)
          else expand(node)
        }
        break
      case 'ArrowLeft':
        if (node?.isBranch && expanded.has(node.id)) collapse(node)
        else {
          const parentId = rowParentId(activeRow)
          if (parentId !== null) moveTo(rows.findIndex((row) => row.key === nodeKey(parentId)))
        }
        break
      case ' ':
        if (node) toggleChecked(node)
        else activate(activeRow)
        break
      case 'Enter':
        activate(activeRow)
        break
      default:
        if (event.key.length !== 1) return
        typeAhead(event.key)
    }
    event.preventDefault()
  }

  const rowFromEvent = (event: MouseEvent) => {
    if (!(event.target instanceof Element)) return null
    const key = event.target.closest<HTMLElement>('[data-key]')?.dataset.key
    const index = rows.findIndex((row) => row.key === key)
    const row = rows[index]
    const part = event.target.closest<HTMLElement>('[data-part]')?.dataset.part
    return row ? { row, index, part } : null
  }

  const handleClick = (event: MouseEvent) => {
    const hit = rowFromEvent(event)
    if (!hit) return
    moveTo(hit.index)
    // The Retry button would otherwise take focus and then disappear.
    viewportRef.current?.focus({ preventScroll: true })
    if (hit.part === 'retry') activate(hit.row)
    if (hit.row.kind !== 'node') return
    if (hit.part === 'twisty') toggleExpanded(hit.row.node)
    if (hit.part === 'checkbox') toggleChecked(hit.row.node)
  }

  const handleDoubleClick = (event: MouseEvent) => {
    const hit = rowFromEvent(event)
    if (hit && hit.part === undefined) activate(hit.row)
  }

  const renderRow = (index: number) => {
    const row = rows[index]
    if (!row) return null
    const layout: RowLayout = {
      domId: domIdOf(row.key),
      rowKey: row.key,
      top: index * rowHeight,
      height: rowHeight,
      active: index === activeIndex,
    }
    if (row.kind !== 'node') return <StatusRow key={row.key} row={row} {...layout} />
    const { node } = row
    return (
      <NodeRow
        key={row.key}
        node={node}
        expanded={expanded.has(node.id)}
        loading={statuses.get(node.id)?.kind === 'loading'}
        state={triStateAt(summary, store.indexOf.get(node.id) ?? -1)}
        {...layout}
      />
    )
  }

  return (
    <Card>
      <Title id={`${id}-label`}>{label}</Title>
      {error === null ? (
        <Viewport
          ref={viewportRef}
          role="tree"
          tabIndex={0}
          aria-labelledby={`${id}-label`}
          aria-activedescendant={activeRow ? domIdOf(activeRow.key) : undefined}
          style={{ height }}
          onScroll={syncScroll}
          onKeyDown={handleKeyDown}
          onClick={handleClick}
          onDoubleClick={handleDoubleClick}
        >
          <Sizer role="none" style={{ height: rows.length * rowHeight }}>
            {mounted.map(renderRow)}
          </Sizer>
        </Viewport>
      ) : (
        <ErrorMessage role="alert">{error}</ErrorMessage>
      )}
    </Card>
  )
}
