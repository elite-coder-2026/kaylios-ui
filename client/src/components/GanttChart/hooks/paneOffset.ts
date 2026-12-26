import { isRightToLeft } from '../../EventCalendar/hooks/isRightToLeft'

/** How far a place on the screen is from the start of an element, in the direction of the page. */
export const paneOffset = (element: Element, clientX: number): number => {
  const { left, right } = element.getBoundingClientRect()
  return isRightToLeft(element) ? right - clientX : clientX - left
}
