export interface Notice {
  id: number
  message: string
  onDismiss: () => void
}

export interface NoticesProps {
  notices: readonly Notice[]
}
