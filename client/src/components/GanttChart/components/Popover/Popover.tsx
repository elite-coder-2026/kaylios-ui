import { useEffect, useMemo, useRef } from 'react'
import { firstTabbable } from '../../../dialog/tabbable'
import { useAnchoredPosition } from '../../../shared/useAnchoredPosition'
import { addLayer, isInLayerAbove } from '../../../EventCalendar/hooks/floatingLayers'
import { useClickOutside } from '../../../EventCalendar/hooks/useClickOutside'
import * as S from './Popover.styles'
import type { PopoverProps } from './Popover.types'

/** A non-modal panel beside an element. Focus moves in when it opens. */
export const Popover = ({ anchor, label, onClose, children }: PopoverProps) => {
  const panelRef = useRef<HTMLDivElement>(null)
  const anchorRef = useMemo(() => ({ current: anchor }), [anchor])
  useAnchoredPosition({ open: true, anchorRef, floatingRef: panelRef })
  // A press on the anchor is left to the anchor, which would otherwise open the panel again.
  useClickOutside(
    true,
    panelRef,
    (target) => {
      if (!isInLayerAbove(panelRef.current, target)) onClose()
    },
    anchorRef,
  )
  useEffect(() => (panelRef.current ? addLayer(panelRef.current) : undefined), [])

  useEffect(() => {
    const panel = panelRef.current
    if (panel) (firstTabbable(panel) ?? panel).focus({ preventScroll: true })
  }, [anchor])

  return (
    <S.Panel
      ref={panelRef}
      role="dialog"
      aria-label={label}
      tabIndex={-1}
      onKeyDown={(event) => {
        if (event.key !== 'Escape') return
        event.preventDefault()
        event.stopPropagation()
        onClose()
        anchor.focus()
      }}
      onBlur={(event) => {
        const next = event.relatedTarget
        if (!next || next === anchor || event.currentTarget.contains(next)) return
        if (!isInLayerAbove(event.currentTarget, next)) onClose()
      }}
    >
      {children}
    </S.Panel>
  )
}
