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
  // Allow small arithmetic round-off on exact normalized boundaries.
  const eps = Number.EPSILON * 4;
  return {power, timed: power >= SHOT_GAUGE.low-eps && power <= SHOT_GAUGE.high+eps,
    perfect: power >= SHOT_GAUGE.perfectLow-eps && power <= SHOT_GAUGE.perfectHigh+eps};
}
