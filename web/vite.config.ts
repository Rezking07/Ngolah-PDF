import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// base './' supaya build bisa jalan di subfolder GitHub Pages (user.github.io/repo/)
export default defineConfig({
  base: './',
  plugins: [react()],
  build: { chunkSizeWarningLimit: 1500 },
})
