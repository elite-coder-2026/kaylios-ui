import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react'
import { addChildren, buildStore, TreeDataError } from './treeModel'
import type { BranchStatus, TreeNode, TreeStore } from './treeModel'

export type LoadChildren = (args: {
  id: string
  signal: AbortSignal
}) => Promise<readonly TreeNode[]>

interface LoaderState {
  roots: readonly TreeNode[]
  store: TreeStore
  /** Set when the roots themselves are invalid. */
  error: string | null
  statuses: ReadonlyMap<string, BranchStatus>
}

type LoaderAction =
  | { type: 'reset'; roots: readonly TreeNode[] }
  | { type: 'started'; id: string }
  | { type: 'cleared'; id: string }
  | { type: 'loaded'; id: string; children: readonly TreeNode[] }
  | { type: 'failed'; id: string }

const createState = (roots: readonly TreeNode[]): LoaderState => {
  try {
    return { roots, store: buildStore(roots), error: null, statuses: new Map() }
  } catch (error) {
    if (!(error instanceof TreeDataError)) throw error
    return { roots, store: buildStore([]), error: error.message, statuses: new Map() }
  }
}

const withStatus = (state: LoaderState, id: string, status: BranchStatus | null): LoaderState => {
  const statuses = new Map(state.statuses)
  if (status) statuses.set(id, status)
  else statuses.delete(id)
  return { ...state, statuses }
}

const reducer = (state: LoaderState, action: LoaderAction): LoaderState => {
  switch (action.type) {
    case 'reset':
      return createState(action.roots)
    case 'started':
      return withStatus(state, action.id, { kind: 'loading' })
    case 'cleared':
      return state.statuses.has(action.id) ? withStatus(state, action.id, null) : state
    case 'failed':
      return withStatus(state, action.id, { kind: 'error', message: 'Could not load this branch' })
    case 'loaded':
      try {
        const store = addChildren(state.store, action.id, action.children)
        return { ...withStatus(state, action.id, null), store }
      } catch (error) {
        if (!(error instanceof TreeDataError)) throw error
        return withStatus(state, action.id, { kind: 'error', message: error.message })
      }
  }
}

interface TreeLoader {
  store: TreeStore
  error: string | null
  statuses: ReadonlyMap<string, BranchStatus>
  load: (id: string) => void
  /** Aborts a running load and forgets a failed one. */
  cancel: (id: string) => void
}

/** Pass a stable `roots` array: a new one replaces the tree and discards loaded branches. */
export const useTreeLoader = (roots: readonly TreeNode[], loadChildren: LoadChildren): TreeLoader => {
  const [state, dispatch] = useReducer(reducer, roots, createState)
  if (state.roots !== roots) dispatch({ type: 'reset', roots })

  const controllersRef = useRef(new Map<string, AbortController>())
  const loaderRef = useRef(loadChildren)
  useLayoutEffect(() => {
    loaderRef.current = loadChildren
  }, [loadChildren])

  useEffect(() => {
    const controllers = controllersRef.current
    return () => {
      for (const controller of controllers.values()) controller.abort()
      controllers.clear()
    }
  }, [roots])

  const cancel = useCallback((id: string) => {
    controllersRef.current.get(id)?.abort()
    controllersRef.current.delete(id)
    dispatch({ type: 'cleared', id })
  }, [])

  const run = useCallback(async (id: string) => {
    const controllers = controllersRef.current
    controllers.get(id)?.abort()
    const controller = new AbortController()
    const { signal } = controller
    controllers.set(id, controller)
    dispatch({ type: 'started', id })
    try {
      const children = await loaderRef.current({ id, signal })
      // The loader may ignore the signal, so an aborted result is dropped here too.
      if (!signal.aborted) dispatch({ type: 'loaded', id, children })
    } catch {
      if (!signal.aborted) dispatch({ type: 'failed', id })
    } finally {
      if (controllers.get(id) === controller) controllers.delete(id)
    }
  }, [])

  const load = useCallback((id: string) => void run(id), [run])

  return { store: state.store, error: state.error, statuses: state.statuses, load, cancel }
}
