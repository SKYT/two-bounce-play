import {stored} from './game/storage.js?v=arcade1';
import {goalEffect,goalMilestone} from './game/goal-effects.js?v=4de8561';
import {scene, rules} from './game/defaults.js';
import {createRenderer} from './game/render.js?v=actor15';
import {newMatch,charge,cancelCharge,release,advance} from './game/match.js?v=home-items2';
import {enableAudio,tone,swish,setMuted,isMuted,pauseAudio,resumeAudio,startShotCharge,stopShotCharge,shotLaunchSound} from './game/audio.js?v=ball3';
import {mountShotControl,paintShotControl} from './game/shot-control.js?v=ball3';
import {player,feature} from './variant.js?v=home-items2';
const $=s=>document.getElementById(s), start=$('simpleStart'), lobby=$('lobby'), court=$('court'), shot=$('shoot'), canvas=$('view'), status=$('status'), exit=$('exitDialog'), choice=$('runItemDialog'), result=$('gameOver');
let game,draw,frame=0,held=null,paused=null, matchBest=0;
const ballControl=new URLSearchParams(location.search).get('shot')==='ball';
if(ballControl)mountShotControl(shot);
function syncShotControl(now=performance.now()){
  if(ballControl&&game)paintShotControl(shot,game.phase,now-game.since,court.hidden||document.hidden||exit.open||choice.open||paused!==null);
}
const vibration=$("simpleVibration");
const vibrate=pattern=>{if(stored.vibration()) navigator.vibrate?.(pattern);};
const sound=$('simpleSound');
const originalSize=new URLSearchParams(location.search).get('actor')==='100';
const testAt=new URLSearchParams(location.search).get('testAt')==='10';
if(testAt)start.textContent='10번째 슛부터 테스트';
const image=async path=>{const x=new Image();x.src=path;await x.decode();return x};
function score(){
  $('score').textContent=game.goals+'골 / '+game.attempts+'슛';
  $('missCount').textContent='실패 '+game.misses+' / '+(feature.runMissLimit?.(rules.misses,game.runItems)??rules.misses);
  $('records').textContent=game.runItems.points+'점 · '+game.streak+'연속'+(game.goals<10?' · 선택까지 '+(10-game.goals)+'골':game.goals<30?' · 선택까지 '+(30-game.goals)+'골':'');
}
const msg={release:'슛',fumble:'타이밍 놓침 · 공을 놓쳤어요',miss:'림 · 다음 바운드를 보세요',goal:'득점 · 다음 바운드를 보세요',perfect:'PERFECT · 다음 바운드를 보세요',secondBounce:'두 번째 바운드 · 이 자리에서 다음 슛',freeThrow:'범위 이탈 · 자유투 라인에서 다시 시작',ready:'다시 준비 · 초록에서 놓으세요',over:'실패 한도에 도달했어요.'};
function offer(){
  $('runItemHeading').textContent=game.goals+'골 · 이번 판 아이템 하나 선택';
  const cards=$('runItemCards');
  cards.replaceChildren();
  for(const perk of feature.runPerks){
    const b=document.createElement('button'), label=document.createElement('strong'), detail=document.createElement('span');
    b.type='button';b.dataset.perk=perk.id;label.textContent=perk.label;detail.textContent=perk.description;b.append(label,detail);cards.append(b);
    b.onclick=()=>{if(!feature.chooseRunItem(game.runItems,perk.id))return;choice.close();status.textContent=perk.label+' 적용 · 다음 슛';score();shot.focus()};
  }
  choice.showModal();
}
function event(e){
  if(!e)return;
  if(e==='firstBounce'){tone(155,.13);vibrate(10);return}
  if(e==='over'){if(!testAt) stored.recordRun(matchBest);held=null;shot.hidden=true;result.hidden=false;$('result').textContent=game.attempts+'번 슛 · '+game.goals+'골'+(game.runItems?' · '+game.runItems.points+'점':'');$('retry').focus()}
  if(e==='fumble'){held=null;delete shot.dataset.pressed;if(ballControl)stopShotCharge();tone(180,.1)}
  if(e==='release'){if(ballControl)shotLaunchSound();else tone(400,.07);}
  if(e==='miss')tone(310,.13);
  if(e==='secondBounce'||e==='freeThrow'){tone(125,.12);vibrate(10)}
  const basket=e==='perfect'||e==='goal', milestone=basket&&goalMilestone(game.goals);
  if(basket){
    matchBest=Math.max(matchBest,game.streak);
    if(!testAt && matchBest>stored.best()) stored.setBest(matchBest);
    if(e==='perfect')swish();else tone(740,.13);
    const combo=game.streak===3;vibrate(e==='perfect'?[18,34,28]:milestone||combo?[28,38,20]:24);if(milestone||combo)tone(milestone?1040:880,.12);
  }
  status.textContent=milestone?game.goals+'골 · '+goalEffect(game.goals).palette+' '+goalEffect(game.goals).label+'! · '+msg[e]:(msg[e]??'');
  if(e==='release')status.textContent=({perfect:'PERFECT 타이밍 · 슛',timed:'좋은 타이밍 · 슛',early:'조금 빠름 · 슛',late:'조금 늦음 · 슛'})[game.shot.gaugeTiming]??msg[e];
  if(e==='fumble')status.textContent='너무 늦음 · 빨강 전에 놓으세요';
  if(e==='ready')status.textContent='다시 준비 · 초록에서 놓으세요';
  if(game.runItems){feature.recordRunPoints(game.runItems,e);if(feature.offerRunItems(game.runItems,game.goals,e))offer()}
  score();
}
function tick(now){
  frame=0;if(court.hidden||paused!==null)return;
  event(advance(game,now,player.releaseMs));syncShotControl(now);draw(game,now,false,true);
  if(game.phase!=='over')frame=requestAnimationFrame(tick);
}
const arm=()=>{if(!history.state?.twoBounceStep)history.pushState({twoBounceStep:true},'')};
const disarm=()=>{if(history.state?.twoBounceStep)history.back()};
function cancel(){if(ballControl)stopShotCharge();held=null;delete shot.dataset.pressed;if(game?.phase==='hold')cancelCharge(game);syncShotControl()}
function begin(){
  if(!draw||document.hidden)return;
  arm();cancelAnimationFrame(frame);paused=null;held=null;matchBest=0;game=newMatch(undefined,'rhythm');
  game.runItems=feature.newRunItems();
  if(testAt){game.goals=9;game.attempts=9;}
  lobby.hidden=true;court.hidden=false;shot.hidden=false;result.hidden=true;
  status.textContent=ballControl?'공 버튼 누르기 · 초록에서 놓기':'초록일 때 놓기 · 밝은 초록은 PERFECT';
  score();shot.focus();tick(performance.now());
}
function press(id){if(court.hidden||document.hidden||exit.open||choice?.open||paused!==null||held!==null||!charge(game,performance.now()))return false;held=id;shot.dataset.pressed='true';enableAudio();if(ballControl){startShotCharge();syncShotControl()}
  status.textContent='공이 올라오는 박자에 놓으세요 · 빨강은 늦어요';return true}
function lift(id){if(held!==id)return;held=null;delete shot.dataset.pressed;if(ballControl)stopShotCharge();event(release(game,performance.now()));syncShotControl()}
for(const el of ballControl?[shot]:[canvas,shot]){
  el.onpointerdown=e=>{if(e.button===0&&press(e.pointerId)){el.setPointerCapture(e.pointerId);e.preventDefault()}};
  el.onpointerup=e=>lift(e.pointerId);
  el.onpointercancel=el.onlostpointercapture=e=>{if(held===e.pointerId)cancel()};
}
shot.onkeydown=e=>{if(e.key===' '||e.key==='Enter'){e.preventDefault();if(!e.repeat)press('key')}};
shot.onkeyup=e=>{if(e.key===' '||e.key==='Enter')lift('key')};
window.addEventListener('blur',cancel);
function state(){
  if(court.hidden||!game||game.phase==='over')return;
  if(document.hidden||exit.open){if(paused===null){cancel();paused=performance.now();cancelAnimationFrame(frame);frame=0}}
  else if(paused!==null){const gap=performance.now()-paused;paused=null;game.since+=gap;if(Number.isFinite(game.goalAt))game.goalAt+=gap;if(!frame)frame=requestAnimationFrame(tick)}
}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseAudio();else resumeAudio();state()});
const settings=$('simpleSettings'), settingsBtn=$('simpleSettingsButton');
function settingsOpen(on){settings.hidden=!on;for(const id of ['arcadeTitle','arcadeScore','arcadeActions']) $(id).inert=on;(on?sound:settingsBtn).focus()}
settingsBtn.onclick=()=>{arm();settingsOpen(true)};
$('simpleSettingsBack').onclick=()=>{settingsOpen(false);disarm()};
function soundText(){sound.textContent=isMuted()?'소리 꺼짐':'소리 켜짐';sound.setAttribute('aria-pressed',String(!isMuted()))}
sound.onclick=()=>{setMuted(!isMuted());stored.setSound(!isMuted());soundText()};
function vibrationText(){const on=stored.vibration();vibration.textContent=on?'진동 켜짐':'진동 꺼짐';vibration.setAttribute('aria-pressed',String(on));}
vibration.onclick=()=>{stored.setVibration(!stored.vibration());vibrationText();};
function showRecords(){
  const history=stored.runs();
  $('arcadeBest').textContent=String(stored.best());
  $('arcadeHistory').replaceChildren(...Array.from({length:10},(_,i)=>{
    const row=document.createElement('li'), rank=document.createElement('span'), score=document.createElement('span');
    rank.textContent=String(i+1).padStart(2,'0');
    score.textContent=history[i]==null?'·':String(history[i]);
    if(history[i]==null) score.setAttribute('aria-label','기록 없음');
    row.append(rank,score);return row;
  }));
}
function home(){cancelAnimationFrame(frame);frame=0;paused=null;cancel();if(choice?.open)choice.close();court.hidden=true;lobby.hidden=false;settingsOpen(false);showRecords();start.focus();disarm()}
function back(){if(!court.hidden){if(game.phase==='over')home();else if(!exit.open){arm();exit.showModal();state()}}else if(!settings.hidden){settingsOpen(false);disarm()}}
window.addEventListener('popstate',()=>{if(!court.hidden){arm();if(exit.open)resumeExit();else back()}else if(!settings.hidden){settingsOpen(false)}});
$('leave').onclick=back;$('runItemBack').onclick=back;
function resumeExit(){exit.close();resumeAfterExit();}
function resumeAfterExit(){if(court.hidden||paused===null)return;state();syncShotControl();if(choice?.open)$('runItemBack').focus();else shot.focus();}
$('exitContinue').onclick=resumeExit;
$('exitConfirm').onclick=()=>{exit.close();home();};
exit.onclose=resumeAfterExit;
if(choice)choice.oncancel=e=>e.preventDefault();
$('retry').onclick=begin;
start.onclick=begin;setMuted(!stored.sound());soundText();vibrationText();showRecords();
try{
  const [atlasImage,gripImage]=await Promise.all([image('../assets/saemi-atlas.webp'),image('../assets/saemi-grip.webp')]);
  draw=await createRenderer(canvas,{...scene,player:{...player,atlasImage,gripImage}},rules,true,originalSize?1:undefined);start.disabled=false;
}catch(e){console.error(e);start.textContent='다시 불러오기';start.disabled=false;start.onclick=()=>location.reload()}
