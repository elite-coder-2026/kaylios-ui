import type { ReactNode } from 'react'

export interface PopoverProps {
  /** The element it opens beside, which gets focus back when Escape closes it. */
  anchor: HTMLElement
  label: string
  onClose: () => void
  children: ReactNode
}
