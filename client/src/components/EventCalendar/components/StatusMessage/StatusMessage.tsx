import * as S from './StatusMessage.styles'
import type { StatusMessageProps } from './StatusMessage.types'

/** Says why a view may look incomplete. The view itself stays usable below it. */
export const StatusMessage = ({ isLoading, error, onRetry }: StatusMessageProps) => {
  if (error !== null) {
    return (
      <S.Root $isError>
        {error}
        {onRetry && (
          <S.RetryButton type="button" onClick={onRetry}>
            Try again
          </S.RetryButton>
        )}
      </S.Root>
    )
  }
  return isLoading ? <S.Root $isError={false}>Loading events…</S.Root> : null
}
