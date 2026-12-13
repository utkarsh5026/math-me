import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // '/' for local dev and Vercel. The Pages deploy sets BASE_PATH to
  // '/math-me/' because the site lives under the repo name there.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
})
