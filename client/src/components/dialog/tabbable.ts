const CANDIDATES = [
  'a[href]',
  'area[href]',
  'button',
  'input:not([type="hidden"])',
  'select',
  'textarea',
  'iframe',
  'audio[controls]',
  'video[controls]',
  'summary',
  '[contenteditable]:not([contenteditable="false"])',
  '[tabindex]',
].join(',')

const isVisible = (element: HTMLElement): boolean => {
  if (typeof element.checkVisibility === 'function') {
    return element.checkVisibility({ visibilityProperty: true })
  }
  if (getComputedStyle(element).visibility === 'hidden') return false
  for (let node: HTMLElement | null = element; node; node = node.parentElement) {
    if (getComputedStyle(node).display === 'none') return false
    const parent = node.parentElement
    if (parent instanceof HTMLDetailsElement && !parent.open && node.tagName !== 'SUMMARY') return false
  }
  return true
}

const isTabbable = (element: HTMLElement): boolean => {
  const tabIndex = element.getAttribute('tabindex')
  if (tabIndex !== null && Number.parseInt(tabIndex, 10) < 0) return false
  // :disabled also covers controls inside a disabled fieldset.
  return !element.matches(':disabled') && !element.closest('[inert]') && isVisible(element)
}

const isRadio = (element: Element): element is HTMLInputElement =>
  element instanceof HTMLInputElement && element.type === 'radio' && element.name !== ''

const sameGroup = (a: HTMLInputElement, b: HTMLInputElement): boolean =>
  a.name === b.name && a.form === b.form

/** The one radio that stands for its group in the tab order: the checked one, else the first. */
const groupStop = (radio: HTMLInputElement, elements: readonly HTMLElement[]): HTMLElement => {
  const group = elements.filter(isRadio).filter((other) => sameGroup(radio, other))
  return group.find((other) => other.checked) ?? group[0] ?? radio
}

const allTabbable = (root: HTMLElement): readonly HTMLElement[] =>
  [...root.querySelectorAll<HTMLElement>(CANDIDATES)].filter(isTabbable)

export const getTabbable = (root: HTMLElement): readonly HTMLElement[] => {
  const elements = allTabbable(root)
  return elements.filter((element) => !isRadio(element) || groupStop(element, elements) === element)
}

export const firstTabbable = (root: HTMLElement): HTMLElement | null => getTabbable(root)[0] ?? null

/** Where Tab must be redirected to stay inside `root`, or null when the browser can handle it. */
export const wrapTarget = (root: HTMLElement, backwards: boolean): HTMLElement | null => {
  const stops = getTabbable(root)
  const first = stops[0]
  const last = stops.at(-1)
  if (!first || !last) return root
  const { activeElement } = document
  if (!(activeElement instanceof HTMLElement) || !root.contains(activeElement)) {
    return backwards ? last : first
  }
  const current = isRadio(activeElement) ? groupStop(activeElement, allTabbable(root)) : activeElement
  if (backwards) return current === first || current === root ? last : null
  return current === last ? first : null
}
