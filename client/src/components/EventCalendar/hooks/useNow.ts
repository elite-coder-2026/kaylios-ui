import { useSyncExternalStore } from 'react'
import { MINUTE_MS } from '../core/zonedTime'
import type { EpochMs } from '../core/zonedTime'
import { subscribeToMinutes } from './clock'

const getMinute = (): EpochMs => Math.floor(Date.now() / MINUTE_MS) * MINUTE_MS

/** The start of the current minute. Renders again each minute. */
export const useNow = (): EpochMs => useSyncExternalStore(subscribeToMinutes, getMinute)
