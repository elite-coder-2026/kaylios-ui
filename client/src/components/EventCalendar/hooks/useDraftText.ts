import { useState } from 'react'

type Parsed<T> = { ok: true; value: T } | { ok: false; message: string }

interface Options<T> {
  value: T
  format: (value: T) => string
  parse: (text: string) => Parsed<T>
  onChange: (value: T) => void
}

interface DraftText {
  text: string
  /** Why the text was not accepted. The text stays so that it can be corrected. */
  error: string | null
  type: (text: string) => void
  commit: () => void
  reset: () => void
}

/** Lets a field hold unfinished text, and turns it into a value when the user is done. */
export const useDraftText = <T extends string | number>({
  value,
  format,
  parse,
  onChange,
}: Options<T>): DraftText => {
  const [draft, setDraft] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const reset = () => {
    setDraft(null)
    setError(null)
  }

  const [shownValue, setShownValue] = useState(value)
  if (value !== shownValue) {
    setShownValue(value)
    reset()
  }

  return {
    text: draft ?? format(value),
    error,
    type: (text) => {
      setDraft(text)
      setError(null)
    },
    commit: () => {
      if (draft === null) return
      const parsed = parse(draft)
      if (!parsed.ok) {
        setError(parsed.message)
        return
      }
      reset()
      if (parsed.value !== value) onChange(parsed.value)
    },
    reset,
  }
}
