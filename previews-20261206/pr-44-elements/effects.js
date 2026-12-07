import {scene,rules} from './game/defaults.js';
import {createRenderer} from './game/render.js?v=rhythm-fix1';
import {goalEffect,goalEffects,goalPalettes} from './game/goal-effects.js?v=4de8561';
import {newMatch,charge,release,advance} from './game/match.js?v=rhythm-fix1';
import {player} from './variant.js?v=rhythm-fix1';
import {gaugeTimeForPower,shotGaugeFor} from './game/shot-gauge.js?v=rhythm-fix1';
const el=id=>document.getElementById(id);
const shape=el('shape'),palette=el('palette'),again=el('again'),canvas=el('view');
goalEffects.forEach((x,i)=>shape.add(new Option((i+1)*10+'골 · '+x[1],String(i))));
goalPalettes.forEach((x,i)=>palette.add(new Option(i*100+10+'골부터 · '+x[0],String(i))));
const image=async path=>{const i=new Image();i.src=path;await i.decode();return i;};
let request=0,draw;
function replay(){
  if(!draw)return;
  cancelAnimationFrame(request);
  const count=Number(palette.value)*100+(Number(shape.value)+1)*10,effect=goalEffect(count);
  el('caption').textContent=count+'골 · '+effect.palette+' '+effect.label;
  const game=newMatch(undefined,'rhythm');
  game.goals=count-1;
  const held=gaugeTimeForPower(.93,game.goals);
  charge(game,0);release(game,held,()=>.5);
  const start=performance.now();
  // Isolated made-basket pose, no player records or economy.
  advance(game,held+shotGaugeFor('rhythm').detach(player.releaseMs)+rules.flightMs+.001,player.releaseMs);
  game.goalAt=start;game.since=start;
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches;
  function tick(ms){
    const shown=still?60:Math.min(ms-start,effect.duration+95);
    draw(game,start+shown,false,true);
    if(!still&&shown<effect.duration+95)request=requestAnimationFrame(tick);
  }
  tick(start);
}
try{
  const [atlasImage,gripImage]=await Promise.all([image('../assets/saemi-atlas.webp'),image('../assets/saemi-grip.webp')]);
  draw=await createRenderer(canvas,{...scene,player:{...player,atlasImage,gripImage}},rules);
  again.disabled=false;again.onclick=replay;shape.onchange=replay;palette.onchange=replay;
  window.addEventListener('resize',replay,{passive:true});replay();
}catch(error){console.error(error);el('caption').textContent='효과를 불러오지 못했어요. 페이지를 새로고침해 주세요.';}
