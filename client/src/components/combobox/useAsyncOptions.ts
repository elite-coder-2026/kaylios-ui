import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from 'react'
import { initialLoadState, loadReducer } from './comboboxModel'
import type { LoadState, OptionPage } from './comboboxModel'

export type LoadOptions = (args: {
  query: string
  cursor: string | null
  signal: AbortSignal
}) => Promise<OptionPage>

/** One query's worth of requests. Aborting it silences every response still in flight. */
interface Session {
  query: string
  controller: AbortController
  requested: Set<string>
}

interface Args {
  loadOptions: LoadOptions
  query: string
  enabled: boolean
  debounceMs: number
}

interface AsyncOptions {
  state: LoadState
  loadMore: () => void
  retry: () => void
}

export const useAsyncOptions = ({ loadOptions, query, enabled, debounceMs }: Args): AsyncOptions => {
  const [state, dispatch] = useReducer(loadReducer, initialLoadState)
  const sessionRef = useRef<Session | null>(null)
  // An inline loader changes on every render and must not restart the request.
  const loaderRef = useRef(loadOptions)
  useLayoutEffect(() => {
    loaderRef.current = loadOptions
  }, [loadOptions])

  const request = useCallback(async (session: Session, cursor: string | null) => {
    const { signal } = session.controller
    try {
      const page = await loaderRef.current({ query: session.query, cursor, signal })
      // The loader may ignore the signal, so stale responses are dropped here too.
      if (signal.aborted) return
      const repeated = page.nextCursor !== null && session.requested.has(page.nextCursor)
      dispatch({
        type: 'loaded',
        page: { options: page.options, nextCursor: repeated ? null : page.nextCursor },
      })
    } catch {
      if (signal.aborted) return
      dispatch({ type: 'failed' })
    }
  }, [])

  useEffect(() => {
    if (!enabled) return
    const session: Session = { query, controller: new AbortController(), requested: new Set() }
    sessionRef.current = session
    dispatch({ type: 'start' })
    const timer = setTimeout(() => void request(session, null), debounceMs)
    return () => {
      clearTimeout(timer)
      session.controller.abort()
      sessionRef.current = null
      dispatch({ type: 'reset' })
    }
  }, [query, enabled, debounceMs, request])

  const { status, nextCursor } = state

  const loadMore = useCallback(() => {
    const session = sessionRef.current
    if (!session || status !== 'ready' || nextCursor === null) return
    if (session.requested.has(nextCursor)) return
    session.requested.add(nextCursor)
    dispatch({ type: 'startMore' })
    void request(session, nextCursor)
  }, [status, nextCursor, request])

  const retry = useCallback(() => {
    const session = sessionRef.current
    if (!session) return
    if (status === 'error') {
      dispatch({ type: 'start' })
      void request(session, null)
    } else if (status === 'moreError') {
      dispatch({ type: 'startMore' })
      void request(session, nextCursor)
    }
  }, [status, nextCursor, request])

  return { state, loadMore, retry }
}
