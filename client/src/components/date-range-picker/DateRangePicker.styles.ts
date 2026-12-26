import styled from 'styled-components'
import { buttonStyles, cardStyles, floatingStyles, focusRing } from '../shared/styles'

export const Card = styled.div`
  ${cardStyles}
`

export const Fieldset = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  align-items: flex-start;
`

export const GroupLabel = styled.div`
  margin-bottom: 0.5rem;
  font-weight: 600;
`

export const Field = styled.div`
  flex: 1 1 9rem;
  min-width: 0;
`

export const FieldLabel = styled.label`
  display: block;
  margin-bottom: 0.25rem;
  color: var(--kui-text-muted);
  font-size: 0.875rem;
`

export const DateInput = styled.input`
  width: 100%;
  height: 2.5rem;
  padding: 0 0.625rem;
  border: 1px solid var(--kui-border-strong);
  border-radius: 8px;
  background: var(--kui-surface);
  color: inherit;
  /* 16px stops iOS from zooming the page on focus. */
  font: inherit;
  font-size: 1rem;
  font-variant-numeric: tabular-nums;

  &::placeholder {
    color: var(--kui-text-muted);
  }

  &:focus-visible {
    ${focusRing}
  }

  &[aria-invalid='true'] {
    border-color: var(--kui-danger);
  }
`

export const FieldError = styled.p`
  margin: 0.25rem 0 0;
  color: var(--kui-danger);
  font-size: 0.8125rem;
`

export const Actions = styled.div`
  display: flex;
  gap: 0.5rem;
  /* Lines the buttons up with the inputs, below their labels. */
  padding-top: 1.5rem;
`

export const ActionButton = styled.button`
  ${buttonStyles}
  min-height: 2.5rem;
`

export const Popover = styled.div`
  ${floatingStyles}
  padding: 0.75rem;
  overflow: auto;
  overscroll-behavior: contain;

  &:focus-visible {
    ${focusRing}
  }
`

export const Months = styled.div`
  display: flex;
  gap: 1.5rem;
`

export const Message = styled.p`
  max-width: 19rem;
  min-height: 1.45em;
  margin: 0.5rem 0 0;
  color: var(--kui-text-muted);
  font-size: 0.875rem;
`

export const MonthHeader = styled.div`
  display: grid;
  grid-template-columns: 2.25rem 1fr 2.25rem;
  align-items: center;
  margin-bottom: 0.25rem;
`

export const MonthTitle = styled.h3`
  grid-column: 2;
  margin: 0;
  color: var(--kui-text);
  font-size: 1rem;
  font-weight: 600;
  text-align: center;
`

export const NavButton = styled.button`
  ${buttonStyles}
  width: 2.25rem;
  padding: 0;
  border-color: transparent;

  &[data-side='next'] {
    grid-column: 3;
  }
`

export const Grid = styled.table`
  border-spacing: 0 2px;

  th {
    width: 2.5rem;
    height: 2rem;
    padding: 0;
    color: var(--kui-text-muted);
    font-size: 0.75rem;
    font-weight: 500;
    text-align: center;
  }

  td {
    width: 2.5rem;
    height: 2.5rem;
    padding: 0;
    border-radius: 8px;
    font-variant-numeric: tabular-nums;
    text-align: center;
    user-select: none;
  }

  td[data-date] {
    cursor: pointer;
  }

  td[data-date]:hover {
    background: var(--kui-surface-hover);
  }

  td[aria-current='date'] {
    font-weight: 700;
    text-decoration: underline;
    text-underline-offset: 0.25em;
  }

  td[data-range='inside'],
  td[data-range='preview'] {
    border-radius: 0;
    background: var(--kui-accent-soft);
  }

  td[data-range='start'],
  td[data-range='end'],
  td[data-range='both'] {
    background: var(--kui-accent);
    color: var(--kui-accent-text);
  }

  td[data-range='start'] {
    border-start-end-radius: 0;
    border-end-end-radius: 0;
  }

  td[data-range='end'] {
    border-start-start-radius: 0;
    border-end-start-radius: 0;
  }

  td[aria-disabled='true'] {
    color: var(--kui-text-muted);
    cursor: not-allowed;
    text-decoration: line-through;
  }

  td[aria-disabled='true']:not([data-range]) {
    opacity: 0.7;
  }

  td[data-range='start'][aria-disabled='true'],
  td[data-range='end'][aria-disabled='true'],
  td[data-range='both'][aria-disabled='true'] {
    color: var(--kui-accent-text);
  }

  td:focus-visible {
    ${focusRing}
    position: relative;
    z-index: 1;
  }

  /* Seven 40px columns do not fit a 320px screen. */
  @media (max-width: 359px) {
    th,
    td {
      width: 2.25rem;
    }
  }
`
