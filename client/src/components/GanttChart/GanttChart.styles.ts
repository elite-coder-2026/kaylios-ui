import styled from 'styled-components'
import { card, contentBase, token } from './theme/helpers'

export const Root = styled.div`
  ${card}
  ${contentBase}
  display: flex;
  flex-direction: column;
  gap: ${token(({ space }) => space.md)};
  height: 100%;
  max-height: 100dvh;
`

/** Both sides of the chart. Fills the scroller, so that the scrollbars are at the bottom of a short project too. */
export const Panes = styled.div`
  display: flex;
  min-height: 100%;
`

export const GridPane = styled.div.attrs<{ $percent: number }>(({ $percent }) => ({ style: { width: `${$percent}%` } }))<{
  $percent: number
}>`
  display: flex;
  flex: none;
`

/** The only thing that scrolls up and down, so that both sides of the chart always stay in line. */
export const Scroller = styled.div`
  position: relative;
  flex: 1 1 auto;
  min-height: 0;
  overflow: hidden auto;
  border: 1px solid ${token(({ colors }) => colors.border)};
  border-radius: ${token(({ radius }) => radius.md)};
`
