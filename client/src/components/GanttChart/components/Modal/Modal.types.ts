import type { ReactNode, RefObject } from 'react'

export interface ModalProps {
  title: string
  /** An alert dialog interrupts with a question, and is read out in full. */
  role?: 'dialog' | 'alertdialog'
  description?: string
  size: 'small' | 'large'
  /** Asked for by Escape, the close button and a press outside. */
  onClose: () => void
  /** Default the first control in the body, and then in the footer. */
  initialFocusRef?: RefObject<HTMLElement | null>
  footer: ReactNode
  children?: ReactNode
}
