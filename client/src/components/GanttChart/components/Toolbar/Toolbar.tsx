import * as S from './Toolbar.styles'
import type { ToolbarProps } from './Toolbar.types'

export const Toolbar = ({ groups }: ToolbarProps) => (
  <S.Root>
    {groups.map(({ label, actions }) => (
      <S.Group key={label} role="group" aria-label={label}>
        {actions.map((action) => (
          <S.Button
            key={action.id}
            type="button"
            // Not the `disabled` attribute, which would drop the focus after the last undo.
            aria-disabled={action.isDisabled ?? false}
            aria-keyshortcuts={action.shortcut}
            title={action.shortcut === undefined ? undefined : `${action.label} (${action.shortcut})`}
            onClick={() => {
              if (!action.isDisabled) action.onRun()
            }}
          >
            {action.label}
          </S.Button>
        ))}
      </S.Group>
    ))}
  </S.Root>
)
