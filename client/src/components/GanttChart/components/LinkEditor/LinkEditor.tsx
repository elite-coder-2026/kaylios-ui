import { useId, useState } from 'react'
import type { DependencyType } from '../../engine/types.ts'
import { formatLag, parseSignedDuration } from '../../state/durationText'
import { Dropdown } from '../Dropdown/Dropdown'
import { Popover } from '../Popover/Popover'
import * as S from './LinkEditor.styles'
import type { LinkEditorProps } from './LinkEditor.types'

const TYPES: readonly { value: DependencyType; label: string }[] = [
  { value: 'FS', label: 'Finish to start (FS)' },
  { value: 'SS', label: 'Start to start (SS)' },
  { value: 'FF', label: 'Finish to finish (FF)' },
  { value: 'SF', label: 'Start to finish (SF)' },
]

/** Changes or deletes one link. Type and lag are saved together, as one step to undo. */
export const LinkEditor = ({ anchor, fromName, toName, type, lagMinutes, dayMinutes, onSave, onDelete, onClose }: LinkEditorProps) => {
  const id = useId()
  const initialLag = formatLag(lagMinutes, dayMinutes) || '0d'
  const [newType, setNewType] = useState(type)
  const [lag, setLag] = useState(initialLag)
  const [problem, setProblem] = useState<string | null>(null)

  const save = (): void => {
    const parsed = lag === initialLag ? { ok: true as const, value: lagMinutes } : parseSignedDuration(lag, dayMinutes)
    if (!parsed.ok) {
      setProblem(parsed.message)
      return
    }
    const refusal = newType === type && parsed.value === lagMinutes ? null : onSave(newType, parsed.value)
    if (refusal === null) onClose()
    else setProblem(refusal)
  }
  return (
    <Popover anchor={anchor} label="Dependency" onClose={onClose}>
      <S.Form
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          save()
        }}
      >
        <S.Names>
          {fromName} → {toName}
        </S.Names>
        <Dropdown
          label="Type"
          value={newType}
          options={TYPES}
          onChange={(next) => {
            setNewType(next)
            setProblem(null)
          }}
        />
        <S.Field>
          <S.Label htmlFor={`${id}-lag`}>Lag</S.Label>
          <S.Input
            id={`${id}-lag`}
            type="text"
            autoComplete="off"
            aria-invalid={problem !== null}
            aria-describedby={problem === null ? `${id}-hint` : `${id}-problem`}
            value={lag}
            onChange={(event) => {
              setLag(event.target.value)
              setProblem(null)
            }}
          />
          {problem === null ? (
            <S.Hint id={`${id}-hint`}>Such as 2d or 4h. A minus, as in -1d, lets them overlap.</S.Hint>
          ) : (
            <S.Problem id={`${id}-problem`} role="alert">
              {problem}
            </S.Problem>
          )}
        </S.Field>
        <S.Buttons>
          <S.Delete type="button" onClick={onDelete}>
            Delete
          </S.Delete>
          <S.Save type="submit">Save</S.Save>
        </S.Buttons>
      </S.Form>
    </Popover>
  )
}
