import {
  createContext,
  use,
  useCallback,
  useEffect,
  useId,
  useInsertionEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { ReactNode, RefObject, SyntheticEvent } from 'react'
import { createPortal } from 'react-dom'
import { Backdrop, Body, CloseButton, Description, Footer, Header, Panel, Title } from './Dialog.styles'
import { closeDialog, isTopDialog, openDialog, pathFrom } from './dialogStack'
import { firstTabbable, wrapTarget } from './tabbable'

export interface DialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  footer?: ReactNode
  role?: 'dialog' | 'alertdialog'
  /** When false, Escape and backdrop presses do nothing and the close button is hidden. */
  dismissible?: boolean
  /** Return false to keep the dialog open. */
  onBeforeClose?: () => boolean | Promise<boolean>
  initialFocusRef?: RefObject<HTMLElement | null>
  returnFocusRef?: RefObject<HTMLElement | null>
}

/** Longer than the 180ms exit animation, for when its end event never fires. */
const EXIT_FALLBACK_MS = 300

const AncestorsContext = createContext<readonly string[]>([])

const stop = (event: SyntheticEvent) => event.stopPropagation()

// React bubbles portal events to the opener's React ancestors, which must not see them.
const isolatedEvents = {
  onBlur: stop,
  onChange: stop,
  onClick: stop,
  onContextMenu: stop,
  onDoubleClick: stop,
  onFocus: stop,
  onInput: stop,
  onKeyUp: stop,
  onMouseDown: stop,
  onMouseUp: stop,
  onPointerDown: stop,
  onPointerUp: stop,
  onReset: stop,
  onSubmit: stop,
  onTouchEnd: stop,
  onTouchStart: stop,
}

const subscribeToNothing = () => () => {}

const prefersReducedMotion = (): boolean =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches

export const Dialog = ({
  open,
  onOpenChange,
  title,
  description,
  children,
  footer,
  role = 'dialog',
  dismissible = true,
  onBeforeClose,
  initialFocusRef,
  returnFocusRef,
}: DialogProps) => {
  const id = useId()
  const titleId = `${id}-title`
  const descriptionId = `${id}-description`
  const isClient = useSyncExternalStore(subscribeToNothing, () => true, () => false)

  const parentAncestors = use(AncestorsContext)
  const ancestors = useMemo(() => [...parentAncestors, id], [parentAncestors, id])

  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)
  const footerRef = useRef<HTMLDivElement>(null)
  const openerRef = useRef<Element | null>(null)
  const pressRef = useRef({ down: false, up: false })
  /** Identifies the pending onBeforeClose call. Cleared when the dialog closes or unmounts. */
  const attemptRef = useRef<symbol | null>(null)
  const [busy, setBusy] = useState(false)

  // Outlives `open` until the exit animation ends.
  const [present, setPresent] = useState(open)
  if (open && !present) setPresent(true)
  const mounted = isClient && (open || present)
  const closing = mounted && !open
  const state = closing ? 'closing' : 'open'

  // Insertion effects run before autoFocus moves focus into the dialog.
  useInsertionEffect(() => {
    if (open && isClient) openerRef.current = document.activeElement
  }, [open, isClient])

  useEffect(() => {
    const root = rootRef.current
    if (!open || !isClient || !root) return
    const { activeElement } = document
    const opener = root.contains(activeElement) ? openerRef.current : activeElement
    openDialog({ id, ancestors: parentAncestors, element: root, returnPath: pathFrom(opener) })

    if (isTopDialog(id)) {
      const target =
        initialFocusRef?.current ??
        (root.contains(document.activeElement) ? document.activeElement : null) ??
        (bodyRef.current && firstTabbable(bodyRef.current)) ??
        (footerRef.current && firstTabbable(footerRef.current))
      if (target instanceof HTMLElement) target.focus({ preventScroll: true })
      if (!root.contains(document.activeElement)) panelRef.current?.focus({ preventScroll: true })
    }

    return () => {
      attemptRef.current = null
      setBusy(false)
      // The element to focus is whichever one the ref holds at close time.
      // oxlint-disable-next-line react-hooks/exhaustive-deps
      closeDialog(id, returnFocusRef?.current ?? null)
    }
  }, [open, isClient, id, parentAncestors, initialFocusRef, returnFocusRef])

  useLayoutEffect(() => {
    if (!closing) return
    const finish = () => setPresent(false)
    if (prefersReducedMotion()) {
      finish()
      return
    }
    const panel = panelRef.current
    const handleEnd = (event: AnimationEvent) => {
      // Animations inside the content bubble here too.
      if (event.target === panel) finish()
    }
    panel?.addEventListener('animationend', handleEnd)
    const timer = setTimeout(finish, EXIT_FALLBACK_MS)
    return () => {
      panel?.removeEventListener('animationend', handleEnd)
      clearTimeout(timer)
    }
  }, [closing])

  useEffect(() => {
    const root = rootRef.current
    const viewport = window.visualViewport
    if (!open || !isClient || !root || !viewport) return
    const fit = () => {
      // Pinch zoom also shrinks the visual viewport, but should not resize the dialog.
      const zoomed = viewport.scale > 1.01
      const top = zoomed ? 0 : Math.max(0, viewport.offsetTop)
      const bottom = zoomed ? 0 : Math.max(0, window.innerHeight - viewport.height - top)
      root.style.setProperty('--dialog-inset-top', `${top}px`)
      root.style.setProperty('--dialog-inset-bottom', `${bottom}px`)
    }
    fit()
    viewport.addEventListener('resize', fit)
    viewport.addEventListener('scroll', fit)
    return () => {
      viewport.removeEventListener('resize', fit)
      viewport.removeEventListener('scroll', fit)
    }
  }, [open, isClient])

  // A rejection is left unhandled on purpose, so it reaches the app's error reporting.
  const requestClose = useCallback(async () => {
    if (attemptRef.current) return
    if (!onBeforeClose) {
      onOpenChange(false)
      return
    }
    const attempt = Symbol('close attempt')
    attemptRef.current = attempt
    try {
      const answer = onBeforeClose()
      if (typeof answer !== 'boolean') setBusy(true)
      const allowed = typeof answer === 'boolean' ? answer : await answer
      if (allowed && attemptRef.current === attempt) onOpenChange(false)
    } finally {
      if (attemptRef.current === attempt) {
        attemptRef.current = null
        setBusy(false)
      }
    }
  }, [onBeforeClose, onOpenChange])

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return
      if (!isTopDialog(id)) return
      if (event.key === 'Escape') {
        event.preventDefault()
        if (dismissible) void requestClose()
      } else if (event.key === 'Tab' && panelRef.current) {
        const target = wrapTarget(panelRef.current, event.shiftKey)
        if (!target) return
        event.preventDefault()
        target.focus()
      }
    },
    [id, dismissible, requestClose],
  )

  // Catches keys pressed while focus is on body. Keys from inside are stopped at the root below.
  useEffect(() => {
    if (!open) return
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [open, handleKeyDown])

  if (!mounted) return null

  return createPortal(
    <AncestorsContext value={ancestors}>
      <div
        ref={rootRef}
        style={{ position: 'relative' }}
        {...isolatedEvents}
        onKeyDown={(event) => {
          handleKeyDown(event.nativeEvent)
          event.stopPropagation()
        }}
      >
        <Backdrop
          data-state={state}
          onPointerDown={(event) => {
            pressRef.current = { down: event.target === event.currentTarget, up: false }
          }}
          onPointerUp={(event) => {
            pressRef.current.up = event.target === event.currentTarget
          }}
          onClick={() => {
            // After a drag, click fires on the common ancestor, so both ends are checked.
            const { down, up } = pressRef.current
            pressRef.current = { down: false, up: false }
            if (down && up && dismissible && isTopDialog(id)) void requestClose()
          }}
        >
          <Panel
            ref={panelRef}
            role={role}
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            aria-busy={busy || undefined}
            tabIndex={-1}
            data-state={state}
            inert={closing}
          >
            <Header>
              <div>
                <Title id={titleId}>{title}</Title>
                {description && <Description id={descriptionId}>{description}</Description>}
              </div>
              {dismissible && (
                <CloseButton
                  type="button"
                  aria-label="Close"
                  aria-disabled={busy || undefined}
                  onClick={() => void requestClose()}
                >
                  <span aria-hidden="true">×</span>
                </CloseButton>
              )}
            </Header>
            <Body ref={bodyRef}>{children}</Body>
            {footer && <Footer ref={footerRef}>{footer}</Footer>}
          </Panel>
        </Backdrop>
      </div>
    </AncestorsContext>,
    document.body,
  )
}
