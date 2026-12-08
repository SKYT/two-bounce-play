// Experimental court, not ranked play. Stable technique profiles are runtime
// data only; neither the classic rules nor the character recipe wire format changes.
export const WALL_CONTACT = .42;
export const techniques = Object.freeze({
  normal:Object.freeze({label:'기본 점프슛',lift:1,retreat:0,arc:48,side:0}),
  high:Object.freeze({label:'고타점 슛',lift:1.25,retreat:0,arc:62,side:0}),
  fade:Object.freeze({label:'페이드어웨이',lift:1,retreat:18,arc:0,side:70})
});
const skills=Object.freeze({saemi:'high',lara:'fade'});
export function skillFor(player) {
  const id=player?.custom?player.rhythmId:player?.id?.replace(/-mannequin$/,'');
  return Object.hasOwn(skills,id)?skills[id]:null;
}
export function techniqueProfile(technique) {
  return Object.hasOwn(techniques,technique)?techniques[technique]:techniques.normal;
}
// Screen-space dimensions are relative to the normal flight contact point.
// Each profile's window is a fraction of the original target width.
export const walls = Object.freeze({
  open:Object.freeze({label:'수비 없음',half:0,rise:0,counter:null,matched:1,other:1,hint:'기본 슛 연습'}),
  high:Object.freeze({label:'높은 수비벽',half:30,rise:24,counter:'high',matched:1,other:.25,hint:'고타점 슛 유리'}),
  close:Object.freeze({label:'밀착 수비벽',half:20,rise:13,counter:'fade',matched:1,other:.25,hint:'페이드어웨이 유리'}),
  wide:Object.freeze({label:'넓은 수비벽',half:52,rise:28,counter:'high',matched:2/3,other:.25,hint:'고타점 슛 유리 · 정밀 조준'}),
  double:Object.freeze({label:'복합 수비벽',half:44,rise:40,counter:null,matched:1/6,other:1/6,hint:'모든 기술 정밀 조준'})
});
export const difficulties = Object.freeze({
  easy:Object.freeze({label:'입문',pattern:Object.freeze(['open','high','open','close'])}),
  standard:Object.freeze({label:'일반',pattern:Object.freeze(['high','close'])}),
  challenge:Object.freeze({label:'도전',pattern:Object.freeze(['high','wide','close','double'])})
});
export const difficultyOf = id => Object.hasOwn(difficulties,id)?id:'standard';
export const wallProfile = id => Object.hasOwn(walls,id)?walls[id]:walls.high;
export function wallFor(attempts,difficulty='standard') {
  const pattern=difficulties[difficultyOf(difficulty)].pattern;
  return pattern[(Number.isSafeInteger(attempts)&&attempts>=0?attempts:0)%pattern.length];
}
export const wallLabel = wall => wallProfile(wall).label;
export function enableDefense(game,player,difficulty='standard') {
  difficulty=difficultyOf(difficulty);
  game.defense={difficulty,wall:wallFor(game.attempts,difficulty),skill:skillFor(player),technique:'normal'};
  return game;
}
export function chooseTechnique(game,technique) {
  if(game?.phase!=='ready'||!game.defense||
      (technique!=='normal'&&(!(technique==='high'||technique==='fade')||technique!==game.defense.skill)))return false;
  game.defense.technique=technique;
  return true;
}
export function matchesWall(defense) {
  const counter=wallProfile(defense.wall).counter;
  return !!counter && defense.technique===counter;
}
// The green gauge must show the actual winning interval. The classic band
// remains unchanged; normal/wrong technique needs the existing PERFECT window.
export function defenseBand(band,defense,targetWidth) {
  if(!defense)return band;
  const wall=wallProfile(defense.wall);
  const half=targetWidth*(matchesWall(defense)?wall.matched:wall.other)/2;
  return {center:band.center,low:Math.max(0,band.low,band.center-half),high:Math.min(1,band.high,band.center+half)};
}
export function defendShot(defense,withinWindow) {
  const technique=defense.technique, profile=techniqueProfile(technique);
  if(defense.wall==='open')return {wall:'open',technique,blocked:false,arc:0,side:0};
  const matched=matchesWall(defense), clears=withinWindow;
  return {wall:defense.wall,technique,blocked:!clears,
    arc:clears?(technique==='fade'&&!matched?48:profile.arc):0,
    side:clears?profile.side:0};
}
export function nextWall(game) {
  if(game.defense)game.defense.wall=wallFor(game.attempts,game.defense.difficulty);
}
