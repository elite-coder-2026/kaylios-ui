import * as S from './Notices.styles'
import type { NoticesProps } from './Notices.types'

/** Changes that were refused or could not be saved. The live region has already announced them. */
export const Notices = ({ notices }: NoticesProps) =>
  notices.length === 0 ? null : (
    <S.List aria-label="Problems">
      {notices.map(({ id, message, onRetry, onDismiss }) => (
        <S.Item key={id}>
          <S.Message>{message}</S.Message>
          {onRetry && (
            <S.Button type="button" onClick={onRetry}>
              Try again
            </S.Button>
          )}
          <S.Button type="button" onClick={onDismiss}>
            Dismiss
          </S.Button>
        </S.Item>
      ))}
    </S.List>
  )
