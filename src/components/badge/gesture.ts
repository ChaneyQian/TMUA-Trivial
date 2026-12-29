export type GestureAxis = 'none' | 'flip' | 'pull';

export function lockGestureAxis(dx: number, dy: number): GestureAxis {
  const x = Math.abs(dx);
  const y = Math.abs(dy);
  if (x >= 10 && x >= y * 1.15) return 'flip';
  if (y >= 12 && y >= x * 1.25) return 'pull';
  return 'none';
}

export function flipProgress(dx: number, opened: boolean, span: number): number {
  const start = opened ? 1 : 0;
  return span > 0 ? Math.max(0, Math.min(1, start - dx / span)) : start;
}

/** Velocities are in CSS pixels per millisecond. */
export function shouldCommitFlip(progress: number, vx: number, opened: boolean): boolean {
  return opened ? progress <= 0.66 || vx >= 0.35 : progress >= 0.34 || vx <= -0.35;
}

export function lanyardPull(dy: number): number {
  return dy > 0 ? 26 * (1 - Math.exp(-dy / 48)) : Math.max(-140, dy * 0.72);
}

export function shouldStowPull(dy: number, vy: number): boolean {
  return dy <= -68 || vy <= -0.45;
}

export function isLongPress(durationMs: number): boolean {
  return durationMs >= 420;
}
