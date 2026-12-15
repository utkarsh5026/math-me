/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // '/' for local dev and Vercel. The Pages deploy sets BASE_PATH to
  // '/math-me/' because the site lives under the repo name there.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  test: {
    coverage: {
      provider: 'v8',
      // The game logic. Pages and components are UI and are not unit-tested.
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/**/*.test.ts'],
      reporter: ['text', 'html', 'json-summary'],
      // The math itself must stay fully tested: generators, tricks, solver,
      // staircase and review deck. Coverage dropping here fails CI.
      thresholds: {
        'src/lib/{problems,rng,tricks,target,compare,adaptive,srs,play,dates,slide,glow,sumtrail,pour,nim,balance,dots,roll,pancakes,robots,dollar,code,puzzle,puzzleStats,onboarding,howto,pourHowto,mines,minesHowto}.ts': {
          lines: 100, functions: 100, statements: 100, branches: 95,
        },
      },
    },
  },
})
