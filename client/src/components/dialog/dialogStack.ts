import { firstTabbable } from './tabbable'

export interface DialogEntry {
  id: string
  /** Ids of the dialogs this one is rendered inside. */
  ancestors: readonly string[]
  /** The dialog's portal root, a direct child of body. */
  element: HTMLElement
  /** The element focused before opening, followed by its ancestors, nearest first. */
  returnPath: readonly HTMLElement[]
}

interface SavedScroll {
  x: number
  y: number
  overflow: string
  paddingRight: string
}

const BASE_Z_INDEX = 1000

let stack: DialogEntry[] = []
let savedScroll: SavedScroll | null = null
let observer: MutationObserver | null = null
/** Each touched element's own inert attribute, where null means it had none. */
const savedInert = new Map<Element, string | null>()

const restoreInert = (element: Element): void => {
  const original = savedInert.get(element)
  if (original === undefined) return
  if (original === null) element.removeAttribute('inert')
  else element.setAttribute('inert', original)
  savedInert.delete(element)
}

const syncBackground = (): void => {
  const top = stack.at(-1)
  if (!top) {
    for (const element of [...savedInert.keys()]) restoreInert(element)
    return
  }
  for (const element of document.body.children) {
    if (element.contains(top.element)) {
      restoreInert(element)
    } else if (!savedInert.has(element)) {
      savedInert.set(element, element.getAttribute('inert'))
      element.setAttribute('inert', '')
    }
  }
  stack.forEach((entry, index) => {
    entry.element.style.zIndex = String(BASE_Z_INDEX + index)
  })
}

const lockScroll = (): void => {
  const root = document.documentElement
  const { body } = document
  const scrollbarWidth = root.clientWidth === 0 ? 0 : window.innerWidth - root.clientWidth
  savedScroll = {
    x: window.scrollX,
    y: window.scrollY,
    overflow: root.style.overflow,
    paddingRight: body.style.paddingRight,
  }
  if (scrollbarWidth > 0) {
    const padding = Number.parseFloat(getComputedStyle(body).paddingRight) || 0
    body.style.paddingRight = `${padding + scrollbarWidth}px`
  }
  root.style.overflow = 'hidden'
}

const unlockScroll = (): void => {
  if (!savedScroll) return
  const { x, y, overflow, paddingRight } = savedScroll
  savedScroll = null
  document.documentElement.style.overflow = overflow
  document.body.style.paddingRight = paddingRight
  if (window.scrollX !== x || window.scrollY !== y) {
    window.scrollTo({ left: x, top: y, behavior: 'instant' })
  }
}

export const pathFrom = (element: Element | null): readonly HTMLElement[] => {
  const path: HTMLElement[] = []
  for (let node = element; node && node !== document.body; node = node.parentElement) {
    if (node instanceof HTMLElement && node !== document.documentElement) path.push(node)
  }
  return path
}

export const isTopDialog = (id: string): boolean => stack.at(-1)?.id === id

export const openDialog = (entry: DialogEntry): void => {
  // When nested dialogs open in one commit, React runs the inner effect first.
  const index = stack.findIndex((other) => other.ancestors.includes(entry.id))
  const above = stack[index]
  if (above) {
    stack = stack
      .with(index, { ...above, returnPath: [] })
      .toSpliced(index, 0, { ...entry, returnPath: above.returnPath })
  } else {
    stack = [...stack, entry]
  }
  if (stack.length === 1) {
    lockScroll()
    observer = new MutationObserver(syncBackground)
    observer.observe(document.body, { childList: true })
  }
  syncBackground()
}

const tryFocus = (element: HTMLElement | null | undefined): boolean => {
  if (!element?.isConnected || element.closest('[inert]')) return false
  element.focus({ preventScroll: true })
  return document.activeElement === element
}

const forceFocus = (element: HTMLElement): boolean => {
  if (tryFocus(element)) return true
  if (element.hasAttribute('tabindex')) return false
  element.setAttribute('tabindex', '-1')
  element.addEventListener('blur', () => element.removeAttribute('tabindex'), { once: true })
  return tryFocus(element)
}

const restoreFocus = (path: readonly HTMLElement[], preferred: HTMLElement | null): void => {
  if (tryFocus(preferred)) return
  const [opener, ...ancestors] = path
  if (tryFocus(opener)) return
  for (const ancestor of ancestors) {
    if (ancestor.isConnected && tryFocus(firstTabbable(ancestor))) return
  }
  const below = stack.at(-1)
  if (below) {
    if (tryFocus(firstTabbable(below.element))) return
    const panel = below.element.querySelector<HTMLElement>('[aria-modal="true"]')
    if (panel) forceFocus(panel)
    return
  }
  const main = document.querySelector<HTMLElement>('main, [role="main"]')
  if (main && forceFocus(main)) return
  tryFocus(firstTabbable(document.body))
}

/** Removes a dialog from any position and, if it was on top, hands focus back. */
export const closeDialog = (id: string, preferred: HTMLElement | null): void => {
  const index = stack.findIndex((entry) => entry.id === id)
  const entry = stack[index]
  if (!entry) return
  const wasTop = index === stack.length - 1
  const above = stack[index + 1]
  if (above) {
    const opener = above.returnPath[0]
    // The dialog above would return focus into the one now closing, so it inherits its opener.
    if (!opener || entry.element.contains(opener)) {
      stack = stack.with(index + 1, { ...above, returnPath: entry.returnPath })
    }
  }
  stack = stack.toSpliced(index, 1)
  if (stack.length === 0) {
    observer?.disconnect()
    observer = null
  }
  syncBackground()
  if (wasTop) restoreFocus(entry.returnPath, preferred)
  if (stack.length === 0) unlockScroll()
}
