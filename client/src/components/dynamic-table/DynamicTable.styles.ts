import styled from 'styled-components'
import { cardStyles, focusRing } from '../shared/styles'

export const Card = styled.section`
  ${cardStyles}
`

export const Title = styled.h2`
  margin: 0 0 0.75rem;
  color: var(--kui-text);
  font-size: 1.125rem;
  font-weight: 600;
  line-height: 1.3;
  letter-spacing: normal;
`

export const ErrorMessage = styled.p`
  margin: 0;
  padding: 0.75rem;
  border-radius: 8px;
  background: var(--kui-danger-soft);
  color: var(--kui-danger);
  overflow-wrap: anywhere;
`

export const ScrollRegion = styled.div`
  position: relative;
  max-height: min(32rem, 70vh);
  overflow: auto;
  border: 1px solid var(--kui-border);
  border-radius: 8px;

  &:focus-visible {
    ${focusRing}
  }
`

export const Table = styled.table`
  width: 100%;
  border-spacing: 0;
  border-collapse: separate;

  thead {
    position: sticky;
    top: 0;
    z-index: 1;
  }

  th,
  td {
    padding: 0.5rem 0.75rem;
    border-bottom: 1px solid var(--kui-border);
    text-align: start;
    white-space: nowrap;
  }

  th {
    background: var(--kui-surface-muted);
    font-weight: 600;
    vertical-align: bottom;
  }

  th[scope='colgroup'] {
    border-inline-end: 1px solid var(--kui-border);
    text-align: center;
  }

  th[aria-sort] {
    padding: 0;
  }

  td {
    max-width: 24rem;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  [data-align='end'] {
    font-variant-numeric: tabular-nums;
    text-align: end;
  }

  tbody tr:last-child td {
    border-bottom: 0;
  }

  tbody tr:hover td {
    background: var(--kui-surface-muted);
  }
`

export const SortButton = styled.button`
  display: flex;
  gap: 0.375rem;
  align-items: center;
  width: 100%;
  min-height: 2.5rem;
  padding: 0.5rem 0.75rem;
  border: 0;
  background: transparent;
  color: inherit;
  font: inherit;
  cursor: pointer;

  [data-align='end'] > & {
    justify-content: flex-end;
  }

  &:hover {
    background: var(--kui-surface-hover);
  }

  &:focus-visible {
    ${focusRing}
    outline-offset: -2px;
  }
`

export const SortIcon = styled.span`
  width: 1em;
  color: var(--kui-accent);
  text-align: center;
`

export const EmptyValue = styled.span`
  color: var(--kui-text-muted);
`

export const Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
  align-items: center;
  justify-content: space-between;
  margin-top: 0.75rem;
  color: var(--kui-text-muted);
`

export const Pager = styled.div`
  display: flex;
  gap: 0.5rem;
`
