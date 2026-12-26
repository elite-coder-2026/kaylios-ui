export interface Notice {
  id: string
  message: string
  onRetry: (() => void) | null
  onDismiss: () => void
}

export interface NoticesProps {
  notices: readonly Notice[]
}
