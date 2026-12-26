import { useSyncExternalStore } from 'react'
import * as S from './LiveRegion.styles'
import type { LiveRegionProps } from './LiveRegion.types'

/** The calendar's only live region. Everything that is announced goes through its announcer. */
export const LiveRegion = ({ announcer }: LiveRegionProps) => (
  <S.Region role="status">{useSyncExternalStore(announcer.subscribe, announcer.getMessage)}</S.Region>
)
