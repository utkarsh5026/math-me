import { useRef, useState } from "react";
import { pressMask, toggle, type TogglePuzzle } from "../engine/index.ts";
import { playPresses, pressOrder } from "../scenes/toggleReveal.ts";

export interface ToggleResult {
  presses: number;
  best: number;
  hintsUsed: number;
  gaveUp: boolean;
}

export function ToggleBoard({ puzzle, onDone }: { puzzle: TogglePuzzle; onDone: (r: ToggleResult) => void }) {
  const { n } = puzzle;
  const [board, setBoard] = useState(puzzle.board);
  const [presses, setPresses] = useState(0);
  const [hints, setHints] = useState(0);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const cellRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const best = toggle.solve(puzzle);

  const flip = (i: number) => setBoard((b) => b ^ pressMask(n, i));

  const press = (i: number) => {
    if (busy) return;
    const next = board ^ pressMask(n, i);
    setBoard(next);
    setPresses((p) => p + 1);
    if (next === 0) onDone({ presses: presses + 1, best: best.work, hintsUsed: hints, gaveUp: false });
  };

  const showWhy = async () => {
    if (busy) return;
    setBusy(true);
    const order = pressOrder(best.answer, n * n);
    setBoard(puzzle.board);
    setMessage(`Watch: these ${order.length} presses clear it.`);
    await playPresses(cellRefs.current, order, flip);
    setMessage("Now the same presses in reverse order.");
    setBoard(puzzle.board);
    await playPresses(cellRefs.current, [...order].reverse(), flip);
    setMessage("Same result. Order doesn't matter, and pressing twice cancels.");
    setBusy(false);
    onDone({ presses, best: best.work, hintsUsed: hints, gaveUp: true });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-lg font-medium">Lights out, {n}x{n}</h2>
        <span className="text-sm text-stone-500">{presses} presses</span>
      </div>
      <p className="text-sm text-stone-600">Tapping a square flips it and its neighbours. Turn every light off.</p>
      <div className="mx-auto grid w-full max-w-xs gap-2" style={{ gridTemplateColumns: `repeat(${n}, 1fr)` }}>
        {Array.from({ length: n * n }, (_, i) => {
          const on = (board >> i) & 1;
          return (
            <button
              key={i}
              ref={(el) => {
                cellRefs.current[i] = el;
              }}
              aria-label={`Square ${i + 1}, ${on ? "on" : "off"}`}
              onClick={() => press(i)}
              className={`cell aspect-square rounded-xl border ${on ? "border-amber-600 bg-amber-400" : "border-stone-300 bg-white"}`}
            />
          );
        })}
      </div>
      <p className="min-h-10 text-sm">{message}</p>
      <div className="flex gap-2">
        <button
          className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm"
          onClick={() => {
            const i = Math.min(hints, 2);
            setMessage(`Hint ${i + 1}: ${toggle.hints[i]}`);
            setHints((h) => Math.min(h + 1, 3));
          }}
        >
          Hint
        </button>
        <button className="flex-1 rounded-lg border border-stone-300 px-3 py-2 text-sm" onClick={showWhy}>
          Show why
        </button>
      </div>
    </div>
  );
}
