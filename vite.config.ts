/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  // '/' for local dev and Vercel. The Pages deploy sets BASE_PATH to
  // '/math-me/' because the site lives under the repo name there.
  base: process.env.BASE_PATH || '/',
  plugins: [react(), tailwindcss()],
  // The prototype lab (src/lab) is in dev and in Vercel preview deployments, so
  // a prototype can be seen on a pull request's preview link. Production, CI and
  // the Pages deploy leave it out (Vercel sets VERCEL_ENV to 'preview' only there).
  define: { 'import.meta.env.VITE_LAB': JSON.stringify(process.env.VERCEL_ENV === 'preview') },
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
        'src/lib/{problems,rng,tricks,target,compare,adaptive,srs,play,dates,slide,glow,sumtrail,pour,nim,balance,dots,roll,pancakes,curtain,curtainHowto,robots,dollar,code,wrap,puzzle,puzzleStats,onboarding,howto,pourHowto,wrapHowto,mines,minesHowto,words,ladder,ladderHowto,sprint,hive,hiveHowto,fillin,fillinHowto,trace,traceHowto,sumtrailHowto,pop,gateRunner,gateRunnerHowto,bossBattle,bossHowto}.ts': {
          lines: 100, functions: 100, statements: 100, branches: 95,
        },
      },
    },
  },
})
