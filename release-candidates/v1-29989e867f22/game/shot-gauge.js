// Rhythm timing constants. Classic uses the distance band and normal charge clock.
export const SHOT_GAUGE = Object.freeze({
  startMs: 1195, minMs: 700, stepGoals: 10, stepMs: 55, curve: 1.25,
  leadTrimMs: 280,
  low: .78, high: .98, perfectLow: .90, perfectHigh: .96
});

export function gaugeStage(goals) {
  return 1 + Math.min(
    Math.floor(Math.max(0, goals) / SHOT_GAUGE.stepGoals),
    Math.ceil((SHOT_GAUGE.startMs - SHOT_GAUGE.minMs) / SHOT_GAUGE.stepMs)
  );
}

const GREEN_FRACTION = SHOT_GAUGE.low ** (1/SHOT_GAUGE.curve);
function baseDuration(goals) {
  return Math.max(SHOT_GAUGE.minMs, SHOT_GAUGE.startMs - (gaugeStage(goals)-1)*SHOT_GAUGE.stepMs);
}
function leadTrim(base) {
  // Ease in newcomers without changing the late-run floor or shrinking release windows.
  return Math.round(SHOT_GAUGE.leadTrimMs * (base-SHOT_GAUGE.minMs) / (SHOT_GAUGE.startMs-SHOT_GAUGE.minMs));
}
export function gaugeDuration(goals) {
  const base = baseDuration(goals);
  return base-leadTrim(base);
}

export function gaugePower(elapsed, goals) {
  const base = baseDuration(goals), trim = leadTrim(base);
  const green = base*GREEN_FRACTION-trim;
  const oldElapsed = elapsed < green ? elapsed*(green+trim)/green : elapsed+trim;
  return Math.min(1, Math.max(0, oldElapsed/base)) ** SHOT_GAUGE.curve;
}

// Map a normalized gauge mark back to the real input clock for boundary checks.
export function gaugeTimeForPower(power, goals) {
  const base = baseDuration(goals), trim = leadTrim(base);
  const oldGreen = base*GREEN_FRACTION, oldElapsed = base*power**(1/SHOT_GAUGE.curve);
  return oldElapsed < oldGreen ? oldElapsed*(oldGreen-trim)/oldGreen : oldElapsed-trim;
}

export function gaugeRelease(held, goals) {
  const power = gaugePower(held, goals);
  const timing=gaugeTiming(power);
  return {power, timed: timing==='timed'||timing==='perfect', perfect: timing==='perfect'};
}

/** Share threshold boundaries with the input judge, including exact-edge rounding. */
const TIMING_EPS = Number.EPSILON * 4;

export function gaugeTiming(power, earlyBonus=0) {
  if (power < Math.max(0,SHOT_GAUGE.low-earlyBonus)-TIMING_EPS) return 'early';
  if (power > SHOT_GAUGE.high+TIMING_EPS) return 'late';
  if (power >= SHOT_GAUGE.perfectLow-TIMING_EPS && power <= SHOT_GAUGE.perfectHigh+TIMING_EPS) return 'perfect';
  return 'timed';
}

/** Fit the existing highest gather pose to the start of the perfect window. */
export function gaugeGatherTime(power, holdPoses, fallbackMs) {
  const peakMs=holdPoses?.at(-1)?.[0] ?? fallbackMs;
  return power >= SHOT_GAUGE.perfectLow - TIMING_EPS ? peakMs : power / SHOT_GAUGE.perfectLow * peakMs;
}

// Compress only the lift to the established release keyframe in the rhythm preview.
export function shotDetachMs(rigReleaseMs, gaugePreview) {
  return gaugePreview ? Math.round(rigReleaseMs * 17 / 23) : rigReleaseMs;
}

/** @typedef {{
 * id: string, style: string, feedback: boolean, fumbleCueMs: number,
 * duration: (goals: number, classicChargeMs: number) => number,
 * power: (elapsed: number, goals: number, classicChargeMs: number) => number,
 * judge: (power: number, band: {center:number,low:number,high:number}, targetWidth:number, earlyBonus?:number) =>
 *   {error:number, timed:boolean, perfect:boolean, timing:string|null},
 * timing: (power: number, earlyBonus?:number) => string|null,
 * detach: (rigReleaseMs: number) => number,
 * gather?: typeof gaugeGatherTime
 * }} ShotGaugeProfile
 */

/** @type {Map<string, ShotGaugeProfile>} */
const profiles = new Map([
  ['classic', {
    id:'classic', style:'classic-bar', feedback:false, fumbleCueMs:0,
    duration:(_goals, chargeMs)=>chargeMs,
    power:(elapsed,_goals,chargeMs)=>Math.max(0,elapsed/chargeMs),
    judge(power,band,targetWidth) {
      const error=power-band.center, timed=power>=band.low && power<=band.high;
      return {error,timed,perfect:timed && Math.abs(error)<=targetWidth/8,timing:null};
    },
    timing:()=>null, detach:rigReleaseMs=>rigReleaseMs
  }],
  ['rhythm', {
    id:'rhythm', style:'rhythm-bar', feedback:true, fumbleCueMs:200,
    duration:gaugeDuration, power:gaugePower,
    judge(power,_band,_width,earlyBonus=0) {
      const timing=gaugeTiming(power,earlyBonus);
      return {error:power-.88,timed:timing==='timed'||timing==='perfect',perfect:timing==='perfect',timing};
    },
    timing:gaugeTiming, detach:rigReleaseMs=>shotDetachMs(rigReleaseMs,true), gather:gaugeGatherTime
  }]
]);

// A saved or unsupported ID never breaks existing play. Boolean true retains the old test API.
/** @param {string|boolean} [id] */
export const shotGaugeFor = (id = 'classic') => profiles.get(id===true?'rhythm':String(id)) ?? profiles.get('classic');
export const shotGaugeIdForMode = mode => mode==='free'||mode==='gauge' ? 'rhythm' : 'classic';

/** Gauge catalog for future settings/development screens. Presets without engine support are not playable. */
const gaugeCatalog = [
  {id:'classic', name:'클래식 막대', kind:'gauge'},
  {id:'rhythm', name:'리듬 막대', kind:'gauge'},
  {id:'oscillating', name:'왕복 막대', kind:'gauge'},
  {id:'circular', name:'원형 회전', kind:'gauge'},
  {id:'target-fade', name:'목표 구간 페이드', kind:'difficulty'}
];
export const listShotGauges = () => gaugeCatalog.map(entry=>({...entry, enabled:profiles.has(entry.id)}));
