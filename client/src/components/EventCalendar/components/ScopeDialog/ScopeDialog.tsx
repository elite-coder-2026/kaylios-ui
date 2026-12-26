import { useId, useState } from 'react'
import type { RecurrenceScope } from '../../EventCalendar.types'
import { Modal } from '../Modal/Modal'
import * as S from './ScopeDialog.styles'
import type { ScopeDialogProps } from './ScopeDialog.types'

const OPTIONS: readonly { scope: RecurrenceScope; label: string }[] = [
  { scope: 'one', label: 'This event' },
  { scope: 'following', label: 'This and following events' },
  { scope: 'all', label: 'All events' },
]

/** Asks how much of a repeating event a change applies to. */
export const ScopeDialog = ({ action, title, canChooseOne, onChoose, onClose }: ScopeDialogProps) => {
  const name = useId()
  const options = OPTIONS.filter(({ scope }) => canChooseOne || scope !== 'one')
  const [chosen, setChosen] = useState<RecurrenceScope>(canChooseOne ? 'one' : 'following')
  const Confirm = action === 'delete' ? S.Delete : S.Save
  return (
    <Modal
      title={action === 'delete' ? 'Delete repeating event' : 'Change repeating event'}
      size="small"
      onClose={onClose}
      footer={
        <>
          <S.Cancel type="button" onClick={onClose}>
            Cancel
          </S.Cancel>
          <Confirm type="button" onClick={() => onChoose(chosen)}>
            {action === 'delete' ? 'Delete' : 'Save'}
          </Confirm>
        </>
      }
    >
      <S.Options>
        <S.Legend>
          {action === 'delete' ? 'What do you want to delete of' : 'What do you want to change of'} “{title}”?
        </S.Legend>
        {options.map(({ scope, label }) => (
          <S.Option key={scope}>
            <input type="radio" name={name} checked={scope === chosen} onChange={() => setChosen(scope)} />
            {label}
          </S.Option>
        ))}
      </S.Options>
    </Modal>
  )
}
