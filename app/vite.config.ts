import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Relative base so the bundle works at any GitHub Pages path.
export default defineConfig({
  base: './',
  plugins: [react()],
})
