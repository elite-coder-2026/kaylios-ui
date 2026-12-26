import { useId } from 'react'
import type { KeyboardEvent } from 'react'
import * as S from './EventEditor.styles'
import type { TextFieldProps } from './EventEditor.types'

export const TextField = ({
  label,
  value,
  problem,
  onChange,
  onEnter,
  isMultiline = false,
  isNumber = false,
}: TextFieldProps) => {
  const id = useId()
  const shared = {
    id,
    value,
    'aria-invalid': problem !== undefined,
    'aria-describedby': problem === undefined ? undefined : `${id}-error`,
  }
  const handleKeyDown = (event: KeyboardEvent) => {
    if (!onEnter || event.key !== 'Enter' || event.nativeEvent.isComposing) return
    event.preventDefault()
    onEnter()
  }
  return (
    <S.Field $isNarrow={isNumber}>
      <S.Label htmlFor={id}>{label}</S.Label>
      {isMultiline ? (
        <S.TextArea {...shared} onChange={(event) => onChange(event.target.value)} />
      ) : (
        <S.Input
          {...shared}
          type="text"
          autoComplete="off"
          inputMode={isNumber ? 'numeric' : undefined}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={handleKeyDown}
          $isNarrow={isNumber}
        />
      )}
      {problem !== undefined && <S.Error id={`${id}-error`}>{problem}</S.Error>}
    </S.Field>
  )
}
