export interface ToolbarAction {
  id: string
  label: string
  /** A keyboard shortcut that works in the chart, in the format of `aria-keyshortcuts`. */
  shortcut?: string
  isDisabled?: boolean
  onRun: () => void
}

export interface ToolbarProps {
  /** Actions that belong together, each group with a name. */
  groups: readonly { label: string; actions: readonly ToolbarAction[] }[]
}
