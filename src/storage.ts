import { STARTING_RATING, type Family } from "./engine/index.ts";

export interface Progress {
  ratings: Record<Family, number>;
  streak: number;
  lastSolvedDay: number | null;
}

const KEY = "math-me:v1";

export function loadProgress(): Progress {
  const fresh: Progress = {
    ratings: { invariants: STARTING_RATING, strategy: STARTING_RATING, counting: STARTING_RATING },
    streak: 0,
    lastSolvedDay: null,
  };
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...fresh, ...(JSON.parse(raw) as Partial<Progress>) } : fresh;
  } catch {
    return fresh;
  }
}

export function saveProgress(p: Progress): void {
  localStorage.setItem(KEY, JSON.stringify(p));
}
