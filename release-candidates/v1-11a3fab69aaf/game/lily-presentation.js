// Stage uses the production rhythm detach (170 ms). Keep the source rig's
// release cell and post-release cadence, scaling only the wind-up clock.
export function fitStageRelease(spec){
  const sourceRelease=spec.releaseMs, releaseMs=230;
  const flight=spec.poses.flight.map(([t,cell])=>[
    t<sourceRelease?t*releaseMs/sourceRelease:t+releaseMs-sourceRelease,cell
  ]);
  return {...spec,releaseMs,poses:{...spec.poses,flight}};
}
// The ball centre was just above the fingertips in both ready cells.
const FITTING_READY_DROP = Object.freeze([3,2]);
export function fitStageGrip(spec){
  const hands=spec.hands.map(([x,y],i)=>[x,y+(FITTING_READY_DROP[i]??0)]);
  // Reuse the existing visual pickup to meet the same contact point, not a new physics phase.
  return {...spec,hands,catchMs:155};
}

export function fitStagePresentation(spec){
  return {...fitStageGrip(fitStageRelease(spec)),arcadeActorScale:1};
}
