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
    // The solver tests check par against brute force, which takes seconds per
    // test once coverage instruments the code on a shared CI runner. Vitest's
    // 5 s default timed out a different one of them on three branches, so give
    // each test room. This changes no assertion; it only stops a slow runner
    // failing a correct test.
    testTimeout: 30_000,
    coverage: {
      provider: 'v8',
      // The game logic. Pages and components are UI and are not unit-tested.
      include: ['src/lib/**/*.ts'],
      exclude: ['src/lib/**/*.test.ts'],
      reporter: ['text', 'html', 'json-summary'],
      // The math itself must stay fully tested: generators, tricks, solver,
      // staircase and review deck. Coverage dropping here fails CI.
      thresholds: {
        'src/lib/{kitchen,kitchenHowto,borders,bordersHowto,alibi,audio,alibiHowto,problems,rng,ending,deckrun,deckrunScore,deckrunHowto,tricks,target,compare,adaptive,srs,play,dates,slide,glow,glowHowto,sumtrail,sumtrailFeel,sumtrailClear,sumtrailClearHowto,pour,pourBody,pourFlood,pourFloodHowto,nim,hex,hexHowto,hexThink,hexAntics,hexRivals,hexRivalsHowto,cut,cutFall,cutHowto,balance,dots,roll,pancakes,curtain,curtainHowto,curtainTalk,untangle,untangleFree,untangleFreeHowto,untangleFaces,untangleGroove,untangleHowto,untanglePictures,drillSound,dominoes,dominoesHowto,keys,keysHowto,fold,foldHowto,foldPaper,traffic,trafficChain,trafficHowto,liars,liarsHowto,liarsAntics,antics,pattern,patternHowto,patternBand,patternBandHowto,chime,chimeHowto,robots,dollar,code,wrap,wrapRun,puzzle,puzzleStats,onboarding,howto,pourHowto,pourCafe,pourCafeHowto,pourGolf,pourGolfHowto,wrapHowto,mines,minesDig,minesRound,minesHowto,loop,loopHowto,bridges,bridgesHowto,words,defs,ladder,ladderHowto,sprint,hive,hiveHowto,fillin,fillinHowto,wordsquare,wordsquareHowto,trace,traceHowto,sumtrailHowto,pop,popHowto,gateRunner,gateRunnerHowto,stampede,stampedeHowto,checkout,checkoutHowto,shopkeeper,shopHowto,bossBattle,bossHowto,picheats,picheatsHowto,onelie,onelieHowto,groups,groupsHowto,compass,compassHowto,slideHowto,nimHowto,nimDuel,balanceHowto,dotsHowto,rollHowto,pancakesHowto,robotsHowto,dollarHowto,codeHowto,targetHowto,targetHand,news,beatTables,beatTablesHowto,cipher,cipherHowto,memory,memoryTime,memoryHowto,cryptic,crypticHowto,gears,gearsHowto,chaser,chaserHowto,chaserTrail,pastme,pastmeHowto,pastmeTalk,achoo,achooHowto,rule,ruleHowto,pageLoad,loadFacts,search,pals,dailyPuzzle,sharedBoard,beatRun,beatMusic}.ts': {
          lines: 100, functions: 100, statements: 100, branches: 95,
        },
        'src/lib/{beat,chimeRound}.ts': { lines: 100, functions: 100, statements: 100, branches: 95 },
      },
    },
  },
})
