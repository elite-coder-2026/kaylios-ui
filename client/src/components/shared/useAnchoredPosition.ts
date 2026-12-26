import { useLayoutEffect } from 'react'
import type { RefObject } from 'react'

const GAP = 4
const MARGIN = 8

interface Options {
  open: boolean
  anchorRef: RefObject<HTMLElement | null>
  floatingRef: RefObject<HTMLElement | null>
  matchWidth?: boolean
  maxHeight?: number
}

/**
 * Pins a floating element to an anchor while open. It uses the browser's top layer, so scrolling
 * or transformed ancestors cannot clip it and it stays a DOM descendant of its component. That
 * keeps focus containment simple, including inside a modal dialog.
 */
export const useAnchoredPosition = ({
  open,
  anchorRef,
  floatingRef,
  matchWidth = false,
  maxHeight = Number.POSITIVE_INFINITY,
}: Options): void => {
  useLayoutEffect(() => {
    const anchor = anchorRef.current
    const floating = floatingRef.current
    if (!open || !anchor || !floating) return

    if (typeof floating.showPopover === 'function') {
      floating.setAttribute('popover', 'manual')
      floating.showPopover()
    }

    const place = () => {
      const rect = anchor.getBoundingClientRect()
      const viewportWidth = document.documentElement.clientWidth
      const viewportHeight = window.visualViewport?.height ?? window.innerHeight
      floating.style.maxWidth = `${viewportWidth - MARGIN * 2}px`
      if (matchWidth) floating.style.width = `${rect.width}px`

      const scrollTop = floating.scrollTop
      floating.style.maxHeight = 'none'
      const natural = Math.min(floating.scrollHeight + 2, maxHeight)
      const below = viewportHeight - rect.bottom - GAP - MARGIN
      const above = rect.top - GAP - MARGIN
      const flip = natural > below && above > below
      const height = Math.min(natural, Math.max(flip ? above : below, 96))
      floating.style.maxHeight = `${height}px`
      floating.scrollTop = scrollTop

      const left = Math.min(rect.left, viewportWidth - floating.offsetWidth - MARGIN)
      floating.style.left = `${Math.max(MARGIN, left)}px`
      floating.style.top = `${flip ? rect.top - GAP - height : rect.bottom + GAP}px`
      floating.dataset.side = flip ? 'top' : 'bottom'
    }

    // Scrolling inside the floating element does not move the anchor.
    const handleScroll = (event: Event) => {
      if (event.target instanceof Node && floating.contains(event.target)) return
      place()
    }

    place()
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(place) : null
    observer?.observe(anchor)
    for (const child of floating.children) observer?.observe(child)
    window.addEventListener('scroll', handleScroll, true)
    window.addEventListener('resize', place)
    window.visualViewport?.addEventListener('resize', place)
    return () => {
      observer?.disconnect()
      window.removeEventListener('scroll', handleScroll, true)
      window.removeEventListener('resize', place)
      window.visualViewport?.removeEventListener('resize', place)
    }
  }, [open, anchorRef, floatingRef, matchWidth, maxHeight])
}
