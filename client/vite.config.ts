import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react()],
  // The calendar and the Gantt chart have demo pages of their own, so that the build covers them too.
  build: { rolldownOptions: { input: ['index.html', 'event-calendar-demo.html', 'gantt-demo.html'] } },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    restoreMocks: true,
  },
})
