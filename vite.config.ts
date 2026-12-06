import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Relative base so the build works from any static host path (GitHub Pages, a subfolder, a file share).
export default defineConfig({
  base: './',
  plugins: [react()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 2400,
  },
})
