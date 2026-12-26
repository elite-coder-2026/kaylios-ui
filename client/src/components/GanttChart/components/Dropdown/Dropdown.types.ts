export interface DropdownOption<T extends string> {
  value: T
  label: string
}

export interface DropdownProps<T extends string> {
  label: string
  value: T
  options: readonly DropdownOption<T>[]
  onChange: (value: T) => void
}
