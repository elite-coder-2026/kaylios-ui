import { useLayoutEffect, useState } from 'react'

/** Used until the element has been measured. */
const FIRST_WIDTH = 800

export const useElementWidth = (element: HTMLElement | null): number => {
  const [width, setWidth] = useState(FIRST_WIDTH)
  useLayoutEffect(() => {
    if (!element) return
    const update = (): void => setWidth(element.clientWidth || FIRST_WIDTH)
    update()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(update) : null
    observer?.observe(element)
    return () => observer?.disconnect()
  }, [element])
  return width
}
