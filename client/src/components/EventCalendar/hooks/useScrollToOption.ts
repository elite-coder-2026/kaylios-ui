import { useLayoutEffect } from 'react'
import type { RefObject } from 'react'

/** Keeps an option of an open list in view, without scrolling the page around the list. */
export const useScrollToOption = (listRef: RefObject<HTMLElement | null>, index: number): void => {
  useLayoutEffect(() => {
    const list = listRef.current
    const option = list?.children[index]
    if (!list || !(option instanceof HTMLElement)) return
    const bottom = option.offsetTop + option.offsetHeight
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
    else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight
  }, [listRef, index])
}
