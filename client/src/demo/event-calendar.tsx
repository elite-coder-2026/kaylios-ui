import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { EventCalendarDemo } from './EventCalendarDemo.tsx'

const container = document.getElementById('root')
if (!container) throw new Error('Missing #root')

createRoot(container).render(
  <StrictMode>
    <EventCalendarDemo />
  </StrictMode>,
)
