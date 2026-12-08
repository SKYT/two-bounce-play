// Opt-in preview state: never shares a ledger, save key or ranked score.
export const runPerks = Object.freeze([
  {id:'wide', label:'넓은 림', description:'초록 성공 구간이 3%p 일찍 시작해요. PERFECT와 빨강은 그대로.'},
  {id:'perfect', label:'버저비터', description:'이후 PERFECT 한 골마다 이번 판 점수가 100점 더 올라요.'},
  {id:'heart', label:'한 번 더', description:'이번 판에서 실수 한 번을 더 버틸 수 있어요.'}
]);
export function newRunItems() {
  return {points:0, offered:[], picks:{wide:0,perfect:0,heart:0}, pending:null};
}
export const isArcadeItemMilestone=goals=>Number.isSafeInteger(goals)&&goals>0&&goals%10===0;
export function offerRunItems(state,goals,event,allTens=false) {
  if (!state || state.pending!==null || (event!=='secondBounce'&&event!=='freeThrow') ||
      (allTens?!isArcadeItemMilestone(goals):(goals!==10&&goals!==30)) || state.offered.includes(goals)) return false;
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
export function runEarlyBonus(state) {return (state?.picks.wide??0)*.03;}
export function runMissLimit(base,state) {return base+(state?.picks.heart??0);}


export const arcadeScorePerk=Object.freeze({id:'score-double',label:'2배 점수',description:'이후 골의 기본점수가 100점에서 200점으로 올라요. 코인과 달성 보너스는 그대로.'});

export function equipArcadeDoubleScore(state){
  if(!state||state.pending===null||state.doubleScore===true)return false;
  state.doubleScore=true;
  state.pending=null;
  return true;
}

export function recordArcadePoints(state,event,goals,streak){
  if(!state||(event!=='goal'&&event!=='perfect'))return 0;
  const goalBonus=isArcadeItemMilestone(goals)?20:0;
  const streakBonus=isArcadeItemMilestone(streak)?500:0;
  const added=(state.doubleScore?200:100)+goalBonus+streakBonus;
  state.points+=added;
  return added;
}
