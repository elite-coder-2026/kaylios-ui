export interface Announcer {
  announce: (message: string) => void
  subscribe: (onChange: () => void) => () => void
  getMessage: () => string
}

/** Holds the text of the live region outside React state, so announcing renders only that region. */
export const createAnnouncer = (): Announcer => {
  const listeners = new Set<() => void>()
  let current = ''
  return {
    announce: (message) => {
      // Screen readers ignore unchanged text, so a repeated message differs by an invisible space.
      current = message === current ? `${message}\u00a0` : message
      for (const listener of listeners) listener()
    },
    subscribe: (onChange) => {
      listeners.add(onChange)
      return () => listeners.delete(onChange)
    },
    getMessage: () => current,
  }
}
