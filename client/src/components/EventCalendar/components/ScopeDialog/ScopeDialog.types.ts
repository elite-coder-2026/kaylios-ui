import type { RecurrenceScope } from '../../EventCalendar.types'

export interface ScopeDialogProps {
  action: 'edit' | 'delete'
  title: string
  /** One occurrence cannot have its own repeat rule. */
  canChooseOne: boolean
  onChoose: (scope: RecurrenceScope) => void
  onClose: () => void
}
