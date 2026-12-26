export interface TreeNode {
  id: string
  label: string
  hasChildren: boolean
  children?: readonly TreeNode[]
  disabled?: boolean
}

/**
 * Selection stored as rules. The nearest rule on a node or its ancestors decides, and no rule means
 * unchecked. A checked branch therefore covers children that have not loaded yet.
 */
export interface CheckState {
  checked: ReadonlySet<string>
  unchecked: ReadonlySet<string>
}

export type TriState = 'checked' | 'unchecked' | 'mixed'

export interface StoredNode {
  id: string
  label: string
  disabled: boolean
  isBranch: boolean
  parentId: string | null
  /** 1 for roots. */
  level: number
  /** 1-based position among siblings. */
  position: number
  siblingCount: number
  /** Null until the branch has loaded. */
  childIds: readonly string[] | null
}

export interface TreeStore {
  nodes: ReadonlyMap<string, StoredNode>
  rootIds: readonly string[]
  /** Depth-first order, parents before children. Lets whole-tree passes run as flat loops. */
  order: readonly StoredNode[]
  indexOf: ReadonlyMap<string, number>
  /** The index in `order` of each node's parent, or -1 for roots. */
  parentIndex: Int32Array
}

export class TreeDataError extends Error {}

export const emptyCheckState: CheckState = { checked: new Set(), unchecked: new Set() }

const isAncestorOrSelf = (
  nodes: ReadonlyMap<string, StoredNode>,
  candidate: string,
  from: string | null,
): boolean => {
  for (let id = from; id !== null; id = nodes.get(id)?.parentId ?? null) {
    if (id === candidate) return true
  }
  return false
}

interface PendingSiblings {
  children: readonly TreeNode[]
  parentId: string | null
  level: number
}

/** Adds nodes and everything already nested in them. Uses a work list, so depth is unlimited. */
const insertAll = (nodes: Map<string, StoredNode>, first: PendingSiblings): void => {
  const pending = [first]
  for (let work = pending.pop(); work; work = pending.pop()) {
    const { children, parentId, level } = work
    children.forEach((node, index) => {
      const id = JSON.stringify(node.id)
      if (isAncestorOrSelf(nodes, node.id, nodes.has(node.id) ? parentId : null)) {
        throw new TreeDataError(`Cycle: node ${id} is inside itself`)
      }
      if (nodes.has(node.id)) throw new TreeDataError(`Duplicate node id ${id}`)
      nodes.set(node.id, {
        id: node.id,
        label: node.label,
        disabled: node.disabled ?? false,
        isBranch: node.hasChildren || (node.children?.length ?? 0) > 0,
        parentId,
        level,
        position: index + 1,
        siblingCount: children.length,
        childIds: node.children?.map((child) => child.id) ?? null,
      })
      if (node.children) pending.push({ children: node.children, parentId: node.id, level: level + 1 })
    })
  }
}

const pushReversed = (stack: string[], ids: readonly string[]): void => {
  for (let index = ids.length - 1; index >= 0; index -= 1) {
    const id = ids[index]
    if (id !== undefined) stack.push(id)
  }
}

const createStore = (nodes: ReadonlyMap<string, StoredNode>, rootIds: readonly string[]): TreeStore => {
  const order: StoredNode[] = []
  const indexOf = new Map<string, number>()
  const parentIndex = new Int32Array(nodes.size)
  const stack: string[] = []
  pushReversed(stack, rootIds)
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    const node = nodes.get(id)
    if (!node) continue
    parentIndex[order.length] = node.parentId === null ? -1 : (indexOf.get(node.parentId) ?? -1)
    indexOf.set(id, order.length)
    order.push(node)
    if (node.childIds) pushReversed(stack, node.childIds)
  }
  return { nodes, rootIds, order, indexOf, parentIndex }
}

export const buildStore = (roots: readonly TreeNode[]): TreeStore => {
  const nodes = new Map<string, StoredNode>()
  insertAll(nodes, { children: roots, parentId: null, level: 1 })
  return createStore(nodes, roots.map((node) => node.id))
}

export const addChildren = (
  store: TreeStore,
  parentId: string,
  children: readonly TreeNode[],
): TreeStore => {
  const parent = store.nodes.get(parentId)
  if (!parent || parent.childIds) return store
  const nodes = new Map(store.nodes)
  insertAll(nodes, { children, parentId, level: parent.level + 1 })
  nodes.set(parentId, { ...parent, childIds: children.map((child) => child.id) })
  return createStore(nodes, store.rootIds)
}

export type BranchStatus = { kind: 'loading' } | { kind: 'error'; message: string }

export type TreeRow =
  | { kind: 'node'; key: string; node: StoredNode }
  | { kind: 'loading' | 'empty'; key: string; parent: StoredNode }
  | { kind: 'error'; key: string; parent: StoredNode; message: string }

export const nodeKey = (id: string): string => `node:${id}`
const statusKey = (id: string): string => `status:${id}`

export const flattenVisible = (
  store: TreeStore,
  expanded: ReadonlySet<string>,
  statuses: ReadonlyMap<string, BranchStatus>,
): readonly TreeRow[] => {
  const rows: TreeRow[] = []
  const stack: string[] = []
  pushReversed(stack, store.rootIds)
  for (let id = stack.pop(); id !== undefined; id = stack.pop()) {
    const node = store.nodes.get(id)
    if (!node) continue
    rows.push({ kind: 'node', key: nodeKey(id), node })
    if (!node.isBranch || !expanded.has(id)) continue
    if (node.childIds && node.childIds.length > 0) {
      pushReversed(stack, node.childIds)
      continue
    }
    const key = statusKey(id)
    const status = statuses.get(id)
    if (node.childIds) rows.push({ kind: 'empty', key, parent: node })
    else if (status?.kind === 'error') {
      rows.push({ kind: 'error', key, parent: node, message: status.message })
    } else if (status) rows.push({ kind: 'loading', key, parent: node })
  }
  return rows
}

export const rowParentId = (row: TreeRow): string | null =>
  row.kind === 'node' ? row.node.parentId : row.parent.id

/** Whether a row sits anywhere below a branch. */
export const isRowInside = (store: TreeStore, row: TreeRow, branchId: string): boolean =>
  isAncestorOrSelf(store.nodes, branchId, rowParentId(row))

// Check logic. Each node holds a set of flags for the values found among its leaves. A leaf here is
// any node without loaded children, so an unloaded branch counts as one leaf.
const HAS_UNCHECKED = 1
const HAS_CHECKED = 2
const MIXED = HAS_UNCHECKED | HAS_CHECKED

const isLeaf = (node: StoredNode): boolean => !node.childIds || node.childIds.length === 0

/** Resolves each node's nearest rule, 1 for checked. */
const resolveRules = (store: TreeStore, state: CheckState): Uint8Array => {
  const values = new Uint8Array(store.order.length)
  store.order.forEach((node, index) => {
    if (state.checked.has(node.id)) values[index] = 1
    else if (state.unchecked.has(node.id)) values[index] = 0
    else values[index] = values[store.parentIndex[index] ?? -1] ?? 0
  })
  return values
}

const summarize = (store: TreeStore, values: Uint8Array): Uint8Array => {
  const flags = new Uint8Array(store.order.length)
  for (let index = store.order.length - 1; index >= 0; index -= 1) {
    const node = store.order[index]
    if (!node) continue
    if (isLeaf(node)) flags[index] = values[index] === 1 ? HAS_CHECKED : HAS_UNCHECKED
    const parent = store.parentIndex[index] ?? -1
    if (parent >= 0) flags[parent] = (flags[parent] ?? 0) | (flags[index] ?? 0)
  }
  return flags
}

/**
 * Turns leaf values into the one canonical rule set. A uniform subtree gets at most one rule, on its
 * top node. A mixed branch takes whichever base value needs fewer rules below it, preferring no rule
 * on a tie. The result depends only on the selection, never on how the user reached it.
 */
const toRules = (store: TreeStore, values: Uint8Array, previous: CheckState): CheckState => {
  const { order, parentIndex } = store
  const flags = summarize(store, values)
  // Rules needed among a node's children when it passes down unchecked or checked.
  const belowUnchecked = new Float64Array(order.length)
  const belowChecked = new Float64Array(order.length)
  for (let index = order.length - 1; index >= 0; index -= 1) {
    const parent = parentIndex[index] ?? -1
    if (parent < 0) continue
    let unchecked = flags[index] === HAS_CHECKED ? 1 : 0
    let checked = 1 - unchecked
    if (flags[index] === MIXED) {
      const u = belowUnchecked[index] ?? 0
      const c = belowChecked[index] ?? 0
      unchecked = Math.min(u, c + 1)
      checked = Math.min(c, u + 1)
    }
    belowUnchecked[parent] = (belowUnchecked[parent] ?? 0) + unchecked
    belowChecked[parent] = (belowChecked[parent] ?? 0) + checked
  }

  const checkedIds = new Set<string>()
  const uncheckedIds = new Set<string>()
  const passed = new Uint8Array(order.length)
  order.forEach((node, index) => {
    const inherited = passed[parentIndex[index] ?? -1] ?? 0
    let value = flags[index] === HAS_CHECKED ? 1 : 0
    if (flags[index] === MIXED) {
      const u = belowUnchecked[index] ?? 0
      const c = belowChecked[index] ?? 0
      if (inherited === 0) value = c + 1 < u ? 1 : 0
      else value = u + 1 < c ? 0 : 1
    }
    passed[index] = value
    if (value !== inherited) (value === 1 ? checkedIds : uncheckedIds).add(node.id)
  })
  // Rules for nodes that have not loaded cannot be placed in the tree yet, so they are kept as is.
  for (const id of previous.checked) if (!store.nodes.has(id)) checkedIds.add(id)
  for (const id of previous.unchecked) if (!store.nodes.has(id)) uncheckedIds.add(id)
  return { checked: checkedIds, unchecked: uncheckedIds }
}

export const normalizeCheckState = (store: TreeStore, state: CheckState): CheckState =>
  toRules(store, resolveRules(store, state), state)

/** Every node's displayed state, indexed like `store.order`. */
export const summarizeChecks = (store: TreeStore, state: CheckState): Uint8Array =>
  summarize(store, resolveRules(store, state))

export const triStateAt = (summary: Uint8Array, index: number): TriState => {
  if (summary[index] === MIXED) return 'mixed'
  return summary[index] === HAS_CHECKED ? 'checked' : 'unchecked'
}

export const triStateOf = (store: TreeStore, state: CheckState, id: string): TriState =>
  triStateAt(summarizeChecks(store, state), store.indexOf.get(id) ?? -1)

/**
 * Toggles a node with everything below it. Disabled descendants keep their state, along with their
 * own subtrees. Checks unless every leaf that can change is already checked.
 */
export const toggleCheck = (store: TreeStore, state: CheckState, id: string): CheckState => {
  const start = store.indexOf.get(id)
  const target = start === undefined ? undefined : store.order[start]
  if (start === undefined || !target || target.disabled) return state
  const values = resolveRules(store, state)
  const reachable = new Uint8Array(store.order.length)
  reachable[start] = 1
  const leaves: number[] = []
  // Depth-first order keeps the subtree contiguous, so it ends at the next node this shallow.
  for (let index = start; index < store.order.length; index += 1) {
    const node = store.order[index]
    if (!node || (index > start && node.level <= target.level)) break
    if (index > start && !node.disabled) reachable[index] = reachable[store.parentIndex[index] ?? -1] ?? 0
    if (reachable[index] === 1 && isLeaf(node)) leaves.push(index)
  }
  if (leaves.length === 0) return state
  const next = leaves.every((index) => values[index] === 1) ? 0 : 1
  for (const index of leaves) values[index] = next
  return toRules(store, values, state)
}

/** Finds the next row whose label starts with the typed text, wrapping at the end. */
export const findByPrefix = (rows: readonly TreeRow[], from: number, typed: string): number => {
  const search = (prefix: string, start: number): number => {
    for (let step = 0; step < rows.length; step += 1) {
      const index = (start + step) % rows.length
      const row = rows[index]
      if (row?.kind === 'node' && row.node.label.toLocaleLowerCase().startsWith(prefix)) return index
    }
    return -1
  }
  const text = typed.toLocaleLowerCase()
  // A longer prefix may still match the current row. A single letter always moves on.
  const match = search(text, text.length === 1 ? from + 1 : Math.max(from, 0))
  if (match >= 0 || text.length === 1) return match
  const [letter = ''] = text
  return [...text].every((char) => char === letter) ? search(letter, from + 1) : -1
}
