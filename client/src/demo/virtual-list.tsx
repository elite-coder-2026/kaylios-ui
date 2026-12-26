import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '../index.css'
import { VirtualListDemo } from './VirtualListDemo.tsx'

const container = document.getElementById('root')
if (!container) throw new Error('Missing #root')

createRoot(container).render(
  <StrictMode>
    <VirtualListDemo />
  </StrictMode>,
)
