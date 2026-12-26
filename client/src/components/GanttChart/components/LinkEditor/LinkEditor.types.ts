import type { DependencyType } from '../../engine/types.ts'

export interface LinkEditorProps {
  /** The element that the editor opens beside. */
  anchor: HTMLElement
  fromName: string
  toName: string
  type: DependencyType
  lagMinutes: number
  /** Working minutes in one day. */
  dayMinutes: number
  /** Returns what is wrong, or null when it was saved. */
  onSave: (type: DependencyType, lagMinutes: number) => string | null
  onDelete: () => void
  onClose: () => void
}
