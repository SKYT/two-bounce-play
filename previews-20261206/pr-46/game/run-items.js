// Opt-in preview state: never shares a ledger, save key or ranked score.
export const runPerks = Object.freeze([
  {id:'wide', label:'넓은 림', description:'일반 성공 구간이 양쪽으로 3%p씩 넓어져요. PERFECT 기준은 그대로.'},
  {id:'perfect', label:'버저비터', description:'이후 PERFECT 한 골마다 이번 판 점수가 100점 더 올라요.'},
  {id:'heart', label:'한 번 더', description:'이번 판에서 실수 한 번을 더 버틸 수 있어요.'}
]);
export function newRunItems() {
  return {points:0, offered:[], picks:{wide:0,perfect:0,heart:0}, pending:null};
}
export function offerRunItems(state,goals,event) {
  if (!state || state.pending!==null || (event!=='secondBounce'&&event!=='freeThrow') ||
      (goals!==10&&goals!==30) || state.offered.includes(goals)) return false;
  state.pending=goals;
  state.offered.push(goals);
  return true;
}
export function chooseRunItem(state,id) {
  if (!state || state.pending===null || !runPerks.some(p=>p.id===id)) return false;
  if(id==='wide')state.picks.wide++;
  if(id==='perfect')state.picks.perfect++;
  if(id==='heart')state.picks.heart++;
  state.pending=null;
  return true;
}
export function recordRunPoints(state,event) {
  if (!state) return;
  if(event==='goal')state.points+=100;
  if(event==='perfect')state.points+=150+100*state.picks.perfect;
}
export function expandedRunBand(band,state) {
  const plus=(state?.picks.wide??0)*.03;
  return plus?{...band,low:Math.max(0,band.low-plus),high:Math.min(1,band.high+plus)}:band;
}
export function runMissLimit(base,state) {return base+(state?.picks.heart??0);}
