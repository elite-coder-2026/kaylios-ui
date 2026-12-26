import { MINUTE_MS } from '../core/zonedTime'

/** Calls back at the start of each minute, and when a sleeping page wakes up. */
export const subscribeToMinutes = (onMinute: () => void): (() => void) => {
  let timer: ReturnType<typeof setTimeout>
  const schedule = () => {
    timer = setTimeout(() => {
      onMinute()
      schedule()
    }, MINUTE_MS - (Date.now() % MINUTE_MS))
  }
  const handleVisibility = () => {
    if (document.visibilityState === 'visible') onMinute()
  }
  schedule()
  document.addEventListener('visibilitychange', handleVisibility)
  return () => {
    clearTimeout(timer)
    document.removeEventListener('visibilitychange', handleVisibility)
  }
}
