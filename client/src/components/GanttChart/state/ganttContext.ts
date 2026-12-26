import { createContext, use } from 'react'
import type { GanttFormats } from './formats'

export const FormatsContext = createContext<GanttFormats | null>(null)

export const useFormats = (): GanttFormats => {
  const formats = use(FormatsContext)
  if (!formats) throw new Error('This component must be inside a GanttChart.')
  return formats
}
