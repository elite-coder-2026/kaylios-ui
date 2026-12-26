import type { ReactNode } from 'react'
import { css } from 'styled-components'
import { focusRing, token } from '../theme/helpers'
import { BAR_HEIGHT, BAR_TOP } from './metrics'
import type { Placed } from './viewport'

/** What a bar, a summary and a milestone need to draw themselves. */
export interface BarProps extends Placed {
  taskId: string
  /** The name for screen readers, with dates and state. */
  label: string
  /** The finished part, in pixels from the start of the bar. */
  progressWidth: number
  /** Whether to mark the bar as critical. */
  isCritical: boolean
  hasConflict: boolean
  isSelected: boolean
  /** Whether Tab leads to this bar. */
  isTabStop: boolean
  canEdit: boolean
  /** Whether links can be drawn from this bar. */
  canLink: boolean
  content: ReactNode
}

/** The timeline handles all events of a bar, and finds it by `data-bar`. */
export const barAttributes = ({ taskId, label, isSelected, isTabStop, left, width }: BarProps) => ({
  role: 'button',
  'aria-label': label,
  'aria-pressed': isSelected,
  tabIndex: isTabStop ? 0 : -1,
  'data-bar': taskId,
  $left: left,
  $width: width,
})

export interface BarStyleProps {
  $left: number
  $width: number
}

export const placedStyle = ({ $left, $width }: BarStyleProps) => ({ style: { insetInlineStart: `${$left}px`, width: `${$width}px` } })

export const barBase = css`
  position: absolute;
  top: ${BAR_TOP}px;
  z-index: ${token(({ zIndex }) => zIndex.bar)};
  height: ${BAR_HEIGHT}px;
  color: ${token(({ colors }) => colors.text)};
  font-size: ${token(({ fontSize }) => fontSize.xs)};
  line-height: ${BAR_HEIGHT}px;
  cursor: pointer;

  &:focus {
    outline: none;
  }

  &:focus-visible {
    ${focusRing}
  }
`

/** Stripes, so that critical work can be told apart without seeing the colour. */
export const criticalStripes = css`
  background-image: repeating-linear-gradient(
    135deg,
    transparent 0 5px,
    ${token(({ colors }) => colors.criticalProgress)} 5px 7px
  );
`

/** Text after the end of a bar. */
export const sideLabel = css`
  position: absolute;
  inset-block: 0;
  inset-inline-start: 100%;
  max-width: 240px;
  /* Leaves room for links, which go straight out of a bar before they turn. */
  padding-inline-start: 16px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`

export const conflictMark = css`
  color: ${token(({ colors }) => colors.danger)};
`
