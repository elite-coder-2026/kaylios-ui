import styled from 'styled-components'
import { controlSurface, fieldLabel, token } from '../components/GanttChart/theme/helpers'

export const Page = styled.main`
  display: flex;
  flex-direction: column;
  gap: ${token(({ space }) => space.md)};
  box-sizing: border-box;
  height: 100dvh;
  padding: ${token(({ space }) => space.lg)};
  background: ${token(({ colors }) => colors.surfaceMuted)};
  color: ${token(({ colors }) => colors.text)};
  text-align: start;
`

export const Heading = styled.h1`
  margin: 0;
  color: inherit;
  font-size: ${token(({ fontSize }) => fontSize.xl)};
`

export const Settings = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${token(({ space }) => space.lg)};
  align-items: end;
  font-size: ${token(({ fontSize }) => fontSize.md)};
`

export const Choice = styled.div`
  width: 12rem;
`

export const Chart = styled.div`
  flex: 1;
  min-height: 0;
`

export const Note = styled.label`
  ${fieldLabel}
  display: grid;
  gap: ${token(({ space }) => space.xs)};
`

export const NoteInput = styled.input`
  ${controlSurface}
`
