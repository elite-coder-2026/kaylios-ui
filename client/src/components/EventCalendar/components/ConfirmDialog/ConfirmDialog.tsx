import { useRef } from 'react'
import { Modal } from '../Modal/Modal'
import * as S from './ConfirmDialog.styles'
import type { ConfirmDialogProps } from './ConfirmDialog.types'

/** Asks before something is lost. Focus starts on the safe answer. */
export const ConfirmDialog = ({
  title,
  message,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) => {
  const cancelRef = useRef<HTMLButtonElement>(null)
  return (
    <Modal
      title={title}
      role="alertdialog"
      description={message}
      size="small"
      onClose={onCancel}
      initialFocusRef={cancelRef}
      footer={
        <>
          <S.Cancel ref={cancelRef} type="button" onClick={onCancel}>
            {cancelLabel}
          </S.Cancel>
          <S.Confirm type="button" onClick={onConfirm}>
            {confirmLabel}
          </S.Confirm>
        </>
      }
    />
  )
}
