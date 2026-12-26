export interface StatusMessageProps {
  isLoading: boolean
  error: string | null
  onRetry: (() => void) | undefined
}
