import styled from 'styled-components'
import { button, card, contentBase } from '../../theme/helpers'

/** Reads the text direction where the calendar is, since the dialog itself is attached to the body. */
export const Marker = styled.span`
  display: none;
`

/** `dialogStack` sets the z-index of this element. */
export const Backdrop = styled.div`
  ${contentBase}
  position: fixed;
  inset: 0;
  display: grid;
  place-items: center;
  padding: ${({ theme }) => theme.eventCalendar.space.lg};
  background: ${({ theme }) => theme.eventCalendar.colors.backdrop};
`

export const Panel = styled.div<{ $size: 'small' | 'large' }>`
  ${card}
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.eventCalendar.space.lg};
  width: 100%;
  max-width: ${({ $size }) => ($size === 'small' ? '26rem' : '38rem')};
  max-height: calc(100dvh - 2rem);
  box-shadow: ${({ theme }) => theme.eventCalendar.shadow.floating};

  &:focus {
    outline: none;
  }
`

export const Header = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.eventCalendar.space.md};
  align-items: center;
  justify-content: space-between;
`

export const Title = styled.h2`
  margin: 0;
  color: inherit;
  font-weight: 600;
  font-size: ${({ theme }) => theme.eventCalendar.fontSize.lg};
  overflow-wrap: anywhere;
`

export const CloseButton = styled.button`
  ${button}
`

export const Description = styled.p`
  margin: 0;
  overflow-wrap: anywhere;
`

export const Body = styled.div`
  flex: 0 1 auto;
  min-height: 0;
  /* Room for focus rings, which would be cut off at the edge. */
  margin: -4px;
  padding: 4px;
  overflow: auto;

  &:empty {
    display: none;
  }
`

export const Footer = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.eventCalendar.space.sm};
  justify-content: end;
`
