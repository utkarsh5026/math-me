import { useState } from "react";
import { dailySeed, levelSpec, toggle, updateRatings, type TogglePuzzle } from "./engine/index.ts";
import { loadProgress, saveProgress, type Progress } from "./storage.ts";
import { ToggleBoard, type ToggleResult } from "./ui/ToggleBoard.tsx";

/** A puzzle's starting rating from the solver's work (the minimal number of presses). */
const puzzleRating = (work: number) => 950 + 50 * work;

/** Pick the level whose puzzles you'd solve about 70% of the time. */
function levelFor(rating: number): number {
  const target = rating - 147;
  let bestLevel = 1;
  for (let level = 1; level <= 12; level++) {
    const diff = Math.abs(puzzleRating(levelSpec(level).presses) - target);
    if (diff < Math.abs(puzzleRating(levelSpec(bestLevel).presses) - target)) bestLevel = level;
  }
  return bestLevel;
}

type Screen =
  | { kind: "home" }
  | { kind: "play"; puzzle: TogglePuzzle }
  | { kind: "result"; puzzle: TogglePuzzle; result: ToggleResult; before: number; after: number };

export function App() {
  const [progress, setProgress] = useState<Progress>(loadProgress);
  const [screen, setScreen] = useState<Screen>({ kind: "home" });

  const start = (seed: number) =>
    setScreen({ kind: "play", puzzle: toggle.generate(seed, levelFor(progress.ratings.invariants)) });

  const finish = (puzzle: TogglePuzzle, result: ToggleResult) => {
    const score = result.gaveUp ? 0 : result.hintsUsed > 0 ? 0.5 : 1;
    const before = progress.ratings.invariants;
    const { player } = updateRatings(before, puzzleRating(result.best), score);
    const today = dailySeed();
    const solved = !result.gaveUp;
    const next: Progress = {
      ...progress,
      ratings: { ...progress.ratings, invariants: Math.round(player) },
      streak: solved && progress.lastSolvedDay !== today ? progress.streak + 1 : progress.streak,
      lastSolvedDay: solved ? today : progress.lastSolvedDay,
    };
    setProgress(next);
    saveProgress(next);
    // Give the "why" scene a moment to finish before switching screens.
    setTimeout(() => setScreen({ kind: "result", puzzle, result, before, after: next.ratings.invariants }), result.gaveUp ? 1200 : 400);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-md flex-col gap-6 p-5">
      <header className="flex items-center justify-between">
        <h1 className="text-xl font-medium">math-me</h1>
        <span className="text-sm text-stone-500">{progress.streak} day streak</span>
      </header>

      {screen.kind === "home" && (
        <section className="flex flex-col gap-4">
          <button onClick={() => start(dailySeed())} className="rounded-2xl border border-stone-200 bg-white p-4 text-left">
            <p className="text-xs text-stone-500">Today's puzzle</p>
            <p className="text-lg font-medium">Lights out</p>
            <p className="text-sm text-stone-600">Clear the board in as few presses as you can.</p>
          </button>
          <div className="flex flex-col gap-2">
            {(
              [
                ["Invariants", progress.ratings.invariants, true],
                ["Strategy games", progress.ratings.strategy, false],
                ["Counting paths", progress.ratings.counting, false],
              ] as const
            ).map(([name, rating, ready]) => (
              <div key={name} className="flex justify-between rounded-lg border border-stone-200 px-3 py-2 text-sm">
                <span>{name}</span>
                <span className="text-stone-500">{ready ? rating : "coming next"}</span>
              </div>
            ))}
          </div>
          <button onClick={() => start(Date.now() % 2147483647)} className="rounded-lg border border-stone-300 px-3 py-2 text-sm">
            Random puzzle
          </button>
        </section>
      )}

      {screen.kind === "play" && (
        <ToggleBoard key={`${screen.puzzle.seed}-${screen.puzzle.level}`} puzzle={screen.puzzle} onDone={(r) => finish(screen.puzzle, r)} />
      )}

      {screen.kind === "result" && (
        <section className="flex flex-col gap-4">
          <h2 className="text-lg font-medium">{screen.result.gaveUp ? "Here's the idea" : "Solved"}</h2>
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg bg-stone-100 p-3">
              <p className="text-xs text-stone-500">Your presses</p>
              <p className="text-2xl font-medium">{screen.result.gaveUp ? "-" : screen.result.presses}</p>
            </div>
            <div className="rounded-lg bg-stone-100 p-3">
              <p className="text-xs text-stone-500">Fewest possible</p>
              <p className="text-2xl font-medium">{screen.result.best}</p>
            </div>
          </div>
          <p className="rounded-lg border border-stone-200 p-3 text-sm text-stone-700">
            Order never matters, and pressing a square twice undoes it. So a solution is just a set of squares, and the whole puzzle is a system of
            equations where 1 + 1 = 0.
          </p>
          <p className="text-sm">
            Invariants rating: {screen.before} to {screen.after}
          </p>
          <div className="flex gap-2">
            <button className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm" onClick={() => setScreen({ kind: "home" })}>
              Home
            </button>
            <button className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm" onClick={() => start(Date.now() % 2147483647)}>
              Next puzzle
            </button>
          </div>
        </section>
      )}
    </main>
  );
}
