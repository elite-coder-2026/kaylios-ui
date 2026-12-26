export interface SplitterProps {
  /** The width of the first pane, in percent of the parent element. */
  value: number
  onChange: (value: number) => void
}
