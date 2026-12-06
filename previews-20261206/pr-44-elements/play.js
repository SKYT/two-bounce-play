import {goalEffect,goalMilestone,nextGoalMilestone} from './game/goal-effects.js?v=4de8561';
import {scene, rules} from './game/defaults.js';
import {createRenderer} from './game/render.js?v=4de8561';
import {newMatch,charge,cancelCharge,release,advance} from './game/match.js?v=f8974d5';
import {enableAudio,tone,swish,setMuted,isMuted,pauseAudio,resumeAudio} from './game/audio.js';
import {variant,player,feature} from './variant.js?v=f8974d5';
const $=s=>document.getElementById(s), start=$('simpleStart'), lobby=$('lobby'), court=$('court'), shot=$('shoot'), canvas=$('view'), status=$('status'), exit=$('exitDialog'), choice=$('runItemDialog'), result=$('gameOver');
let game,draw,frame=0,held=null,paused=null;
const sound=$('simpleSound');
const image=async path=>{const x=new Image();x.src=path;await x.decode();return x};
function score(){
  $('score').textContent=game.goals+'골 / '+game.attempts+'슛';
  $('missCount').textContent='실패 '+game.misses+' / '+(feature.runMissLimit?.(rules.misses,game.runItems)??rules.misses);
  $('records').textContent=feature.gaugeStage ? '속도 '+feature.gaugeStage(game.goals)+'단계 · '+game.streak+'연속 · 다음 '+nextGoalMilestone(game.goals)+'골 목표' : game.runItems ? game.runItems.points+'점 · '+game.streak+'연속'+(game.goals<10?' · 선택까지 '+(10-game.goals)+'골':game.goals<30?' · 선택까지 '+(30-game.goals)+'골':'') : feature.nextGoalMilestone ? game.streak+'연속 · '+(feature.nextGoalMilestone(game.goals)??'100')+'골 목표' : game.streak+'연속';
}
const msg={release:'슛',fumble:'타이밍 놓침 · 공을 놓쳤어요',miss:'림 · 다음 바운드를 보세요',goal:'득점 · 다음 바운드를 보세요',perfect:'PERFECT · 다음 바운드를 보세요',secondBounce:'두 번째 바운드 · 이 자리에서 다음 슛',freeThrow:'범위 이탈 · 자유투 라인에서 다시 시작',ready:'다시 준비 · 목표 띠에서 놓으세요',over:'실패 한도에 도달했어요.'};
function offer(){
  $('runItemHeading').textContent=game.goals+'골 · 이번 판 아이템 하나 선택';
  const cards=$('runItemCards');
  cards.replaceChildren();
  for(const perk of feature.runPerks){
    const b=document.createElement('button'), label=document.createElement('strong'), detail=document.createElement('span');
    b.type='button';label.textContent=perk.label;detail.textContent=perk.description;b.append(label,detail);cards.append(b);
    b.onclick=()=>{if(!feature.chooseRunItem(game.runItems,perk.id))return;choice.close();status.textContent=perk.label+' 적용 · 다음 슛';score();shot.focus()};
  }
  choice.showModal();
}
function event(e){
  if(!e)return;
  if(e==='firstBounce'){tone(155,.13);navigator.vibrate?.(10);return}
  if(e==='over'){held=null;shot.hidden=true;result.hidden=false;$('result').textContent=game.attempts+'번 슛 · '+game.goals+'골'+(game.runItems?' · '+game.runItems.points+'점':'');$('retry').focus()}
  if(e==='fumble'){held=null;tone(180,.1)}
  if(e==='release')tone(400,.07);
  if(e==='miss')tone(310,.13);
  if(e==='secondBounce'||e==='freeThrow'){tone(125,.12);navigator.vibrate?.(10)}
  const basket=e==='perfect'||e==='goal', milestone=basket&&goalMilestone(game.goals);
  if(basket){
    if(e==='perfect')swish();else tone(740,.13);
    const combo=game.streak===3;navigator.vibrate?.(e==='perfect'?[18,34,28]:milestone||combo?[28,38,20]:24);if(milestone||combo)tone(milestone?1040:880,.12);
  }
  status.textContent=milestone?game.goals+'골 · '+goalEffect(game.goals).palette+' '+goalEffect(game.goals).label+'! · '+msg[e]:(msg[e]??'');
  if(variant===45&&e==='release')status.textContent=({perfect:'PERFECT 타이밍 · 슛',timed:'좋은 타이밍 · 슛',early:'조금 빠름 · 슛',late:'조금 늦음 · 슛'})[game.shot.gaugeTiming]??msg[e];
  if(variant===45&&e==='fumble')status.textContent='너무 늦음 · 빨강 전에 놓으세요';
  if(variant===45&&e==='ready')status.textContent='다시 준비 · 초록에서 놓으세요';
  if(game.runItems){feature.recordRunPoints(game.runItems,e);if(feature.offerRunItems(game.runItems,game.goals,e))offer()}
  score();
}
function tick(now){
  frame=0;if(court.hidden||paused!==null)return;
  event(advance(game,now,player.releaseMs));draw(game,now,false,true);
  if(game.phase!=='over')frame=requestAnimationFrame(tick);
}
const arm=()=>{if(!history.state?.twoBounceStep)history.pushState({twoBounceStep:true},'')};
const disarm=()=>{if(history.state?.twoBounceStep)history.back()};
function cancel(){held=null;if(game?.phase==='hold')cancelCharge(game)}
function begin(){
  if(!draw||document.hidden)return;
  arm();cancelAnimationFrame(frame);paused=null;held=null;game=newMatch(undefined,variant===45);
  if(feature.newRunItems)game.runItems=feature.newRunItems();
  lobby.hidden=true;court.hidden=false;shot.hidden=false;result.hidden=true;
  status.textContent=variant===45?'초록일 때 놓기 · 밝은 초록은 PERFECT':'꾹 누르고 목표 띠에서 놓으세요';
  score();shot.focus();tick(performance.now());
}
function press(id){if(court.hidden||document.hidden||exit.open||choice?.open||paused!==null||held!==null||!charge(game,performance.now()))return false;held=id;enableAudio();
  status.textContent=variant===45?'공이 올라오는 박자에 놓으세요 · 빨강은 늦어요':'끝에 닿기 전에 놓으세요 · 목표 중앙은 PERFECT';return true}
function lift(id){if(held!==id)return;held=null;event(release(game,performance.now()))}
for(const el of [canvas,shot]){
  el.onpointerdown=e=>{if(e.button===0&&press(e.pointerId)){el.setPointerCapture(e.pointerId);e.preventDefault()}};
  el.onpointerup=e=>lift(e.pointerId);
  el.onpointercancel=e=>{if(held===e.pointerId)cancel()};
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
function settingsOpen(on){settings.hidden=!on;start.hidden=on;settingsBtn.hidden=on;$('fxReviewLink').hidden=on;(on?sound:settingsBtn).focus()}
settingsBtn.onclick=()=>{arm();settingsOpen(true)};
$('simpleSettingsBack').onclick=()=>{settingsOpen(false);disarm()};
function soundText(){sound.textContent=isMuted()?'소리 꺼짐':'소리 켜짐';sound.setAttribute('aria-pressed',String(!isMuted()))}
sound.onclick=()=>{setMuted(!isMuted());soundText()};
function home(){cancelAnimationFrame(frame);frame=0;paused=null;cancel();if(choice?.open)choice.close();court.hidden=true;lobby.hidden=false;settingsOpen(false);start.focus();disarm()}
function back(){if(!court.hidden){if(game.phase==='over')home();else if(!choice?.open&&!exit.open){exit.showModal();state()}}else if(!settings.hidden){settingsOpen(false);disarm()}}
window.addEventListener('popstate',()=>{if(!court.hidden){arm();back()}else if(!settings.hidden){settingsOpen(false)}});
$('leave').onclick=back;
$('exitContinue').onclick=()=>exit.close('continue');
$('exitConfirm').onclick=()=>exit.close('leave');
exit.onclose=()=>{if(exit.returnValue==='leave')home();else{state();shot.focus()}exit.returnValue=''};
if(choice)choice.oncancel=e=>e.preventDefault();
$('retry').onclick=begin;
start.onclick=begin;soundText();
try{
  const [atlasImage,gripImage]=await Promise.all([image('../assets/saemi-atlas.webp'),image('../assets/saemi-grip.webp')]);
  draw=await createRenderer(canvas,{...scene,player:{...player,atlasImage,gripImage}},rules);start.disabled=false;
}catch(e){console.error(e);start.textContent='다시 불러오기';start.disabled=false;start.onclick=()=>location.reload()}
