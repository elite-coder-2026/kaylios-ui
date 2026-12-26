import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { GanttDemo } from './GanttDemo.tsx'

const container = document.getElementById('root')
if (!container) throw new Error('Missing #root')

createRoot(container).render(
  <StrictMode>
    <GanttDemo />
  </StrictMode>,
)
