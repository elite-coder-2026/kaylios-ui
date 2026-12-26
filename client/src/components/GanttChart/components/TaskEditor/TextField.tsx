import { useId } from 'react'
import * as S from './TaskEditor.styles'

interface TextFieldProps {
  label: string
  value: string
  onChange: (value: string) => void
  hint?: string
  problem: string | undefined
}

export const TextField = ({ label, value, onChange, hint, problem }: TextFieldProps) => {
  const id = useId()
  const note = problem ?? hint
  return (
    <S.Field>
      <S.Label htmlFor={id}>{label}</S.Label>
      <S.Input
        id={id}
        type="text"
        autoComplete="off"
        value={value}
        aria-invalid={problem !== undefined}
        aria-describedby={note === undefined ? undefined : `${id}-note`}
        onChange={(event) => onChange(event.target.value)}
      />
      {problem !== undefined ? <S.Problem id={`${id}-note`}>{problem}</S.Problem> : hint !== undefined && <S.Hint id={`${id}-note`}>{hint}</S.Hint>}
    </S.Field>
  )
}
