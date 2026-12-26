import { autoScrollStep } from '../core/dragMath'

export interface ScreenPoint {
  x: number
  y: number
}

/** An element that scrolls, and the part of the screen where its content shows. */
export interface ScrollArea {
  element: Element
  top: number
  bottom: number
  left: number
  right: number
}

/** The page itself, for views that do not scroll on their own. */
export const pageScrollArea = (): ScrollArea => ({
  element: document.scrollingElement ?? document.documentElement,
  top: 0,
  bottom: window.innerHeight,
  left: 0,
  right: window.innerWidth,
})

/**
 * Scrolls by one step when the pointer is near an edge, and returns whether anything moved. Only
 * edges that the pointer has moved towards count, so that a drag can start near an edge.
 */
export const autoScroll = ({ element, top, bottom, left, right }: ScrollArea, at: ScreenPoint, origin: ScreenPoint): boolean => {
  const towards = (step: number, moved: number): number => (step * moved > 0 ? step : 0)
  const before = { x: element.scrollLeft, y: element.scrollTop }
  element.scrollTop += towards(autoScrollStep(at.y, top, bottom), at.y - origin.y)
  element.scrollLeft += towards(autoScrollStep(at.x, left, right), at.x - origin.x)
  return element.scrollLeft !== before.x || element.scrollTop !== before.y
}
