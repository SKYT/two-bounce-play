import {stageZodiacRoster,stageZodiacPortrait} from './stage-zodiac.js?v=roster-names-v1';
import {createRace,createFormation,scoreAt,validLineup,MIN_LANES,MAX_LANES,RESULT_HOLD_MS} from './three-point-race.js?v=6';
import {prepareActors,drawCourt} from './three-point-court.js?v=roster-names-v1';
import {LEADER_AURA_COLORS} from './three-point-aura.js?v=1';
import {isolateWebPlaytest,stored,readNativeSoundPreference} from './storage.js?v=release-audio-v1';
import {inToss,nativeStore,userKey,watchSafeArea} from './toss.js';
import {setMuted,enableAudio,arcadeComboSound,pauseAudio,resumeAudio} from './audio.js';

let soundEnabled=!inToss();
if(inToss()){
  watchSafeArea();
  const store=nativeStore();
  if(store)void userKey().then(key=>readNativeSoundPreference(store,key)).then(enabled=>{
    soundEnabled=enabled;setMuted(!enabled);
  });
}else isolateWebPlaytest();
setMuted(!soundEnabled);

const el=id=>document.getElementById(id);
const roster=new Map(stageZodiacRoster.map(p=>[p.id,p]));
const choices=el('choices'),next=el('next'),back=el('stepBack'),result=el('result');
let phase='count',count=4,selected=[],prediction=null,loading=false;
let race=null,actors=null,raf=0,last=0,clock=-2100,displayTick=-1,lastScores=null,lastScoringEvent=-1;

function button(label,value,pressed,click,img){
  const b=document.createElement('button');
  b.type='button';b.className='choice';b.value=value;
  b.setAttribute('aria-pressed',String(pressed));
  if(img){const art=new Image();art.src=img;art.alt='';b.append(art);}
  const text=document.createElement('span');text.textContent=label;b.append(text);
  b.onclick=click;return b;
}
function drawSetup(focus=false){
  choices.dataset.phase=phase;choices.replaceChildren();
  back.hidden=phase==='count';next.disabled=false;
  if(phase==='count'){
    el('stepNumber').textContent='1 / 3';
    el('stepTitle').textContent='누가 먼저 10골을 넣을까?';
    el('stepHint').textContent='출전 인원을 2~12명 중 골라.';
    next.textContent='선수 고르기';
    for(let n=MIN_LANES;n<=MAX_LANES;n++)choices.append(button(n+'명',n,n===count,()=>{
      if(count!==n){count=n;selected=[];prediction=null;}
      paintChoices();
    }));
  }else{
    const predicting=phase==='pick';
    el('stepNumber').textContent=predicting?'3 / 3':'2 / 3';
    el('stepTitle').textContent=predicting?'예상 우승자 선택':'출전 선수 선택';
    next.textContent=predicting?'레이스 시작':'우승자 고르기';
    for(const p of (predicting?selected.map(id=>roster.get(id)):stageZodiacRoster)){
      choices.append(button(p.name,p.id,predicting?prediction===p.id:selected.includes(p.id),()=>{
        if(loading)return;
        if(predicting)prediction=p.id;
        else if(selected.includes(p.id))selected=selected.filter(id=>id!==p.id);
        else if(selected.length<count)selected.push(p.id);
        paintChoices();
      },stageZodiacPortrait(p.id)));
    }
  }
  paintChoices();
  if(focus)el('stepTitle').focus();
}
function paintChoices(){
  for(const b of choices.querySelectorAll('button')){
    const pressed=phase==='count'?Number(b.value)===count:phase==='pick'?prediction===b.value:selected.includes(b.value);
    b.setAttribute('aria-pressed',String(pressed));
    b.disabled=loading||phase==='lineup'&&!pressed&&selected.length===count;
  }
  if(phase==='lineup')el('stepHint').textContent='선택 '+selected.length+' / '+count+'명 · 이 모드에서는 12간지 모두 출전할 수 있어.';
  if(phase==='pick')el('stepHint').textContent=prediction?roster.get(prediction).name+' 선택 · 모든 선수의 슛 성공 확률은 같아.':'출전 선수 중 예상 1등을 골라.';
  back.disabled=loading;
  next.disabled=loading||phase==='lineup'&&!validLineup(selected,count,roster)||phase==='pick'&&!selected.includes(prediction);
}
back.onclick=()=>{
  if(loading)return;
  phase=phase==='pick'?'lineup':'count';drawSetup(true);
};
next.onclick=async()=>{
  if(loading)return;
  if(phase==='count'){phase='lineup';drawSetup(true);return;}
  if(!validLineup(selected,count,roster))return;
  if(phase==='lineup'){phase='pick';if(!selected.includes(prediction))prediction=null;drawSetup(true);return;}
  if(!selected.includes(prediction))return;
  setMuted(inToss()?!soundEnabled:!stored.sound());enableAudio();
  loading=true;paintChoices();
  el('loadStatus').hidden=false;el('loadStatus').textContent='선수들이 코트에 들어오는 중…';
  try{
    actors=await prepareActors(selected);
    race={...createRace(selected),formation:createFormation(selected)};
    el('loadStatus').hidden=true;startViewing();
  }catch(error){
    console.error(error);el('loadStatus').textContent='경기를 불러오지 못했어. 다시 시작해 줘.';
  }finally {loading=false;paintChoices();}
};
function renderRanks(ms,finished=false){
  const rows=scoreAt(race,ms);
  const key=rows.map(row=>row.id+':'+row.goals).join(',')+(finished?'!':'');
  if(key===lastScores)return;
  lastScores=key;
  const list=el('standings');
  list.style.gridTemplateRows='repeat('+Math.ceil(rows.length/(matchMedia('(orientation:landscape) and (max-height:480px)').matches?3:2))+',auto)';
  list.replaceChildren(...rows.map((row,index)=>{
    const li=document.createElement('li');
    if(row.id===prediction)li.dataset.pick='';
    if(finished&&row.id===race.winner)li.dataset.winner='';
    const lane=race.lanes.findIndex(l=>l.id===row.id)+1;
    for(const value of [String(index+1),lane+' · '+roster.get(row.id).name,String(row.goals)+'골']){
      const s=document.createElement('span');s.textContent=value;li.append(s);
    }
    return li;
  }));
}
const seconds=ms=>(Math.floor(Math.max(0,ms)/100)/10).toFixed(1)+'초';
function startViewing(){
  el('setup').hidden=true;el('arena').hidden=false;
  el('replay').hidden=true;el('elapsed').textContent='0.0초';
  el('raceCaption').textContent='내 예상 1등: '+roster.get(prediction).name;
  last=0;clock=-2100;lastScores=null;displayTick=-1;lastScoringEvent=-1;
  renderRanks(0);
  cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
}
function frame(now){
  if(last)clock+=Math.min(now-last,80);
  last=now;
  const elapsed=Math.max(0,Math.min(clock,race.finishAt));
  const countDown=el('countdown');
  countDown.hidden=clock>=350;
  countDown.textContent=clock<0?String(Math.ceil(-clock/700)):'GO!';
  drawCourt(el('raceCourt'),race,actors,elapsed,prediction,Math.max(0,clock));
  const tick=Math.floor(elapsed/100);
  if(tick!==displayTick){displayTick=tick;el('elapsed').textContent=seconds(elapsed);}
  const scoringEvent=race.hits.findLastIndex(hit=>hit.at<=elapsed);
  if(scoringEvent!==lastScoringEvent){
    lastScoringEvent=scoringEvent;
    renderRanks(elapsed,elapsed>=race.finishAt);
  }
  if(clock<race.finishAt+RESULT_HOLD_MS){raf=requestAnimationFrame(frame);return;}
  const winner=roster.get(race.winner).name;
  const correct=race.winner===prediction;
  const showcase=el('winnerShowcase');
  result.toggleAttribute('data-correct',correct);
  showcase.hidden=!correct;
  el('resultEyebrow').textContent=correct?'우승 예측 적중!':'경기 종료';
  if(correct){
    el('winnerPortrait').src=stageZodiacPortrait(race.winner);
    showcase.style.setProperty('--winner-accent',LEADER_AURA_COLORS[race.winner]);
    arcadeComboSound(true);
  }else el('winnerPortrait').removeAttribute('src');
  el('resultTitle').textContent=correct?winner+' · 1등!':'우승은 '+winner+'!';
  el('resultDetail').textContent='10골 · '+seconds(race.finishAt)+' / 내 예상: '+roster.get(prediction).name;
  el('raceCaption').textContent='1등: '+winner+' · 10골';
  el('replay').hidden=false;
  result.showModal();
  (correct?showcase:el('playAgain')).focus();
}
document.addEventListener('visibilitychange',()=>{last=0;if(document.hidden)pauseAudio();else resumeAudio();});
window.addEventListener('pagehide',pauseAudio);
window.addEventListener('resize',()=>{
  if(!race||el('arena').hidden)return;
  lastScores=null;lastScoringEvent=-2;
  if(clock>=race.finishAt){drawCourt(el('raceCourt'),race,actors,race.finishAt,prediction,clock);renderRanks(race.finishAt,true);}
});
function replay(){
  cancelAnimationFrame(raf);
  if(result.open)result.close();
  el('arena').hidden=true;el('setup').hidden=false;
  race=null;phase='count';selected=[];prediction=null;drawSetup(true);
}
el('playAgain').onclick=el('replay').onclick=replay;
el('winnerShowcase').onclick=el('viewRanks').onclick=()=>{result.close();el('replay').focus();};
drawSetup();
