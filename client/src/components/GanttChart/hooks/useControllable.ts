import { useState } from 'react'

/** State that the application may own. A controlled value always wins, and changes are always reported. */
export const useControllable = <T,>(
  controlled: T | undefined,
  initial: T,
  onChange: ((next: T) => void) | undefined,
): [T, (next: T) => void] => {
  const [own, setOwn] = useState(initial)
  const set = (next: T): void => {
    if (controlled === undefined) setOwn(next)
    onChange?.(next)
  }
  return [controlled ?? own, set]
}
