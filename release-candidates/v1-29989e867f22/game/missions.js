// Mission counters advance only at settled shot boundaries. They are independent
// of visual effects, character selection, free-play rankings and the wallet.
export function missionOf(episode) {
  return episode?.mission ?? null;
}
export function missionCount(game,mission) {
  return mission ? (game.missionState?.count??0) : game.goals;
}
export function missionLabel(mission) {
  return ({streak:'연속 득점',perfect:'PERFECT',counter:'수비 공략'})[mission?.kind]??'득점';
}
export function missionDescription(episode) {
  const m=missionOf(episode);
  return m ? missionLabel(m)+' '+m.target+'회 · 최대 '+m.maxAttempts+'슛' : episode.targetGoals+'골';
}
// A counter goal is a made shot against any actual wall, using a matching
// technique or PERFECT. Every player remains capable of the mission.
export function settleMission(game,mission,event) {
  if(!mission||!['secondBounce','freeThrow','ready'].includes(event))return;
  const prior=game.missionState??{count:0,through:0};
  if(game.attempts<=prior.through)return;
  const hit=event!=='ready'&&game.shot?.hit===true;
  let count=prior.count;
  if(mission.kind==='streak')count=hit?count+1:0;
  if(mission.kind==='perfect'&&hit&&game.shot.perfect)count++;
  if(mission.kind==='counter'&&hit&&game.shot.defense?.wall&&game.shot.defense.wall!=='open'&&!game.shot.defense.blocked)count++;
  game.missionState={count,through:game.attempts};
}
export function missionWon(game,episode) {
  const m=missionOf(episode);
  return m ? missionCount(game,m)>=m.target : game.goals>=episode.targetGoals;
}
export function missionExhausted(game,episode) {
  const m=missionOf(episode);
  return !!m && game.attempts>=m.maxAttempts && !missionWon(game,episode);
}
