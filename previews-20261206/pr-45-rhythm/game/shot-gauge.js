// Experimental tuning only. Ranked/classic charge and scoring metrics stay separate.
export const SHOT_GAUGE = Object.freeze({
  startMs: 1250, minMs: 700, stepGoals: 10, stepMs: 55, curve: 1.25,
  low: .78, high: .98, perfectLow: .90, perfectHigh: .96
});

export function gaugeStage(goals) {
  return 1 + Math.min(
    Math.floor(Math.max(0, goals) / SHOT_GAUGE.stepGoals),
    Math.ceil((SHOT_GAUGE.startMs - SHOT_GAUGE.minMs) / SHOT_GAUGE.stepMs)
  );
}

export function gaugeDuration(goals) {
  return Math.max(SHOT_GAUGE.minMs, SHOT_GAUGE.startMs - (gaugeStage(goals)-1)*SHOT_GAUGE.stepMs);
}

export function gaugePower(elapsed, goals) {
  return Math.min(1, Math.max(0, elapsed/gaugeDuration(goals))) ** SHOT_GAUGE.curve;
}

export function gaugeRelease(held, goals) {
  const power = gaugePower(held, goals);
  const timing=gaugeTiming(power);
  return {power, timed: timing==='timed'||timing==='perfect', perfect: timing==='perfect'};
}

/** Share threshold boundaries with the input judge, including exact-edge rounding. */
export function gaugeTiming(power) {
  const eps=Number.EPSILON*4;
  if (power < SHOT_GAUGE.low-eps) return 'early';
  if (power > SHOT_GAUGE.high+eps) return 'late';
  if (power >= SHOT_GAUGE.perfectLow-eps && power <= SHOT_GAUGE.perfectHigh+eps) return 'perfect';
  return 'timed';
}

/** Fit the existing highest gather pose to the start of the perfect window. */
export function gaugeGatherTime(power, holdPoses, fallbackMs) {
  const peakMs=holdPoses?.at(-1)?.[0] ?? fallbackMs;
  return Math.min(1,power/SHOT_GAUGE.perfectLow)*peakMs;
}
