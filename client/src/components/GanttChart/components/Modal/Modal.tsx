import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import type { KeyboardEvent } from 'react'
import { createPortal } from 'react-dom'
import { closeDialog, openDialog, pathFrom } from '../../../dialog/dialogStack'
import { firstTabbable, wrapTarget } from '../../../dialog/tabbable'
import { isRightToLeft } from '../../../EventCalendar/hooks/isRightToLeft'
import * as S from './Modal.styles'
import type { ModalProps } from './Modal.types'

const NO_ANCESTORS: readonly string[] = []

/** A dialog that keeps focus inside, makes the page inert, and hands focus back when it closes. */
export const Modal = ({
  title,
  role = 'dialog',
  description,
  size,
  onClose,
  initialFocusRef,
  footer,
  children,
}: ModalProps) => {
  const id = useId()
  const markerRef = useRef<HTMLSpanElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const bodyRef = useRef<HTMLDivElement>(null)

  useLayoutEffect(() => {
    if (rootRef.current && markerRef.current) rootRef.current.dir = isRightToLeft(markerRef.current) ? 'rtl' : 'ltr'
  }, [])

  useEffect(() => {
    const root = rootRef.current
    const panel = panelRef.current
    if (!root || !panel) return
    openDialog({ id, ancestors: NO_ANCESTORS, element: root, returnPath: pathFrom(document.activeElement) })
    const body = bodyRef.current
    const target = initialFocusRef?.current ?? (body && firstTabbable(body)) ?? panel
    target.focus({ preventScroll: true })
    return () => closeDialog(id, null)
  }, [id, initialFocusRef])

  const handleKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Escape') {
      event.preventDefault()
      event.stopPropagation()
      onClose()
    } else if (event.key === 'Tab' && panelRef.current) {
      const target = wrapTarget(panelRef.current, event.shiftKey)
      if (!target) return
      event.preventDefault()
      target.focus()
    }
  }

  return (
    <>
      <S.Marker ref={markerRef} />
      {createPortal(
        <S.Backdrop
          ref={rootRef}
          onKeyDown={handleKeyDown}
          onPointerDown={(event) => {
            if (event.target === event.currentTarget) onClose()
          }}
        >
          <S.Panel
            ref={panelRef}
            role={role}
            aria-modal="true"
            aria-labelledby={`${id}-title`}
            aria-describedby={description === undefined ? undefined : `${id}-description`}
            tabIndex={-1}
            $size={size}
          >
            <S.Header>
              <S.Title id={`${id}-title`}>{title}</S.Title>
              <S.CloseButton type="button" aria-label="Close" onClick={onClose}>
                <span aria-hidden="true">✕</span>
              </S.CloseButton>
            </S.Header>
            {description !== undefined && <S.Description id={`${id}-description`}>{description}</S.Description>}
            <S.Body ref={bodyRef}>{children}</S.Body>
            <S.Footer>{footer}</S.Footer>
          </S.Panel>
        </S.Backdrop>,
        document.body,
      )}
    </>
  )
}
