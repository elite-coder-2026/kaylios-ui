import styled from 'styled-components'

export const Page = styled.main`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  gap: ${({ theme }) => theme.eventCalendar.space.lg};
  box-sizing: border-box;
  width: 100%;
  padding: ${({ theme }) => theme.eventCalendar.space.lg};
  background: ${({ theme }) => theme.eventCalendar.colors.surfaceMuted};
  color: ${({ theme }) => theme.eventCalendar.colors.text};
`

export const Controls = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
`

export const Switch = styled.button`
  padding: ${({ theme }) => `${theme.eventCalendar.space.xs} ${theme.eventCalendar.space.md}`};
  border: 1px solid ${({ theme }) => theme.eventCalendar.colors.borderStrong};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
  color: inherit;
  font: inherit;
  cursor: pointer;

  &[aria-pressed='true'] {
    border-color: ${({ theme }) => theme.eventCalendar.colors.accent};
    background: ${({ theme }) => theme.eventCalendar.colors.accentSoft};
  }
`

export const Title = styled.h1`
  margin: 0;
  color: inherit;
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.lg};
  letter-spacing: normal;
`

export const Panel = styled.div`
  display: grid;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  padding: ${({ theme }) => theme.eventCalendar.space.md};
  border: 1px solid ${({ theme }) => theme.eventCalendar.colors.border};
  border-radius: ${({ theme }) => theme.eventCalendar.radius.md};
  background: ${({ theme }) => theme.eventCalendar.colors.surface};
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.sm};
`

export const Label = styled.span`
  flex: 0 0 7rem;
  align-self: center;
  color: ${({ theme }) => theme.eventCalendar.colors.textMuted};
`

export const Description = styled.p`
  margin: 0;
  text-align: start;
`
