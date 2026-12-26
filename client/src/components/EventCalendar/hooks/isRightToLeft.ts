/** Read when a key is pressed, so a change of direction needs no extra tracking. */
export const isRightToLeft = (element: Element): boolean => getComputedStyle(element).direction === 'rtl'
