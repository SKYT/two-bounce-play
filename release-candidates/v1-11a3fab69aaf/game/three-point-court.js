import {formationPoints,raceHudAt} from './three-point-race.js?v=6';
import {loadStageZodiacRig,zodiacArtBase} from './stage-zodiac.js?v=roster-names-v1';
import {loadPlayer} from './player-renderer.js';
import {maskSheet} from './compose.js';
import {court,createCourtPainter} from './art/court.js';
import {hoop,createHoopLayer} from './art/hoop.js';
import {ball,createBallSprite} from './art/ball.js';
import {LEADER_AURA_COLORS,prepareAuraAtlas,paintLeadingAura} from './three-point-aura.js?v=1';

const cache=new Map();
const CELL=128, COLS=4, ROWS=3, SOURCE_CELL=256;
const courtPainter=createCourtPainter({...court,line:'#fff0cf',lineWidth:2.1,key:'#7138293a'},hoop.depthM);
const scene={camera:{angle:0},hoop:{...hoop,edge:'#253e58',board:'#f3ddc3',rim:'#ff7840',pad:'#3555a3'}};
const motionPreference=matchMedia('(prefers-reduced-motion: reduce)');
let ballSprite=null, viewCache=null;

async function compact(url){
  // Original in-game assets; retain the twelve original non-walk cels at their
  // native drawing size. Skip the eight unused walking cels to bound memory.
  const res=await fetch(url);
  if(!res.ok)throw Error('Court asset unavailable');
  const blob=await res.blob();
  const canvas=document.createElement('canvas');
  canvas.width=CELL*COLS;canvas.height=CELL*ROWS;
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  let bmp;
  try{
    if(globalThis.createImageBitmap)bmp=await createImageBitmap(blob,0,0,COLS*SOURCE_CELL,ROWS*SOURCE_CELL,
      {resizeWidth:canvas.width,resizeHeight:canvas.height,resizeQuality:'pixelated'});
  }catch{}
  if(bmp){
    try {ctx.drawImage(bmp,0,0,canvas.width,canvas.height);} finally {bmp.close();}
  }else{
    const local=URL.createObjectURL(blob);
    try{
      const im=new Image();im.src=local;await im.decode();
      ctx.drawImage(im,0,0,COLS*SOURCE_CELL,ROWS*SOURCE_CELL,0,0,canvas.width,canvas.height);
    }finally{URL.revokeObjectURL(local);}
  }
  return canvas;
}
async function decode(id){
  const dir=zodiacArtBase(id);
  const [rig,atlasImage,mask]=await Promise.all([loadStageZodiacRig(id),compact(new URL('court-poses.webp',dir)),compact(new URL('court-grip.png',dir))]);
  const sample=layer=>layer.getContext('2d').getImageData(0,0,layer.width,layer.height);
  const grip=maskSheet(sample(atlasImage),sample(mask),1);
  mask.getContext('2d').putImageData(new ImageData(grip.data,grip.width,grip.height),0,0);
  const actor=await loadPlayer({...rig,cellSize:CELL,atlasImage,gripImage:mask});
  let aura=null;
  const color=LEADER_AURA_COLORS[id];
  return {actor,height:rig.heightM,releaseMs:rig.releaseMs,color,getAura:()=>aura??=prepareAuraAtlas(atlasImage,color)};
}
export async function prepareActors(ids){
  const remaining=[...ids];
  await Promise.all(Array.from({length:Math.min(2,remaining.length)},async()=>{
    while(remaining.length){
      const id=remaining.shift();
      if(!cache.has(id))cache.set(id,decode(id).catch(error=>{cache.delete(id);throw error;}));
      await cache.get(id);
    }
  }));
  return new Map(await Promise.all(ids.map(async id=>[id,await cache.get(id)])));
}

function viewFor(w,h,formation){
  if(viewCache?.w===w&&viewCache?.h===h&&viewCache?.formation===formation)return viewCache;
  const wide=w/h>1.1,center=w*.5;
  const scaleX=Math.min(w*.90/court.widthM,62),scaleY=Math.min(h*(wide?.034:.035),34);
  const baseline=h*(wide?.526:.485),lift=Math.min(h*(wide?.20:.177),scaleX*3.8);
  const project=(x,depth)=>({x:center+x*scaleX,y:baseline+depth*scaleY});
  const rimFeet=project(0,hoop.depthM);
  const rim={x:rimFeet.x,y:rimFeet.y-lift};
  const spots=formationPoints(formation,wide).map(({x,y})=>project(x,y));
  const actorScale=Math.min(wide?1:.94,h*.00165,scaleX*.024);
  const view={project,lift,scale:scaleX};
  viewCache={w,h,formation,view,rim,spots,actorScale,
    order:spots.map((_,i)=>i).sort((a,b)=>spots[a].y-spots[b].y),drawHoop:createHoopLayer(w,h),ballR:Math.max(2.5,scaleX*ball.diameterM*.59)};
  return viewCache;
}
const rgbaColors=['#ffcc78','#93dbe2','#ffd6db','#b0e5b6','#d9c4ff','#ffd294'];
function paintBall(ctx,x,y,r,turn){
  if(!ballSprite)ballSprite=createBallSprite(ball);
  ctx.save();ctx.translate(x,y);ctx.rotate(turn);ctx.imageSmoothingEnabled=false;
  ctx.drawImage(ballSprite,-r,-r,r*2,r*2);ctx.restore();
}

function paintScore(ctx,{x,y,tick,goals},reduced){
  const beat=reduced?0:Math.max(0,Math.min(1,tick));
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y-beat*6));
  ctx.scale(1+beat*.18,1+beat*.18);
  ctx.font='950 16px ui-monospace,monospace';
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  ctx.lineWidth=3;ctx.strokeStyle='#392735';
  ctx.fillStyle=beat>.35?'#fffbee':goals?'#ffe28a':'#fff2cb';
  const text=goals?'+'+goals:'0';
  ctx.strokeText(text,0,0);ctx.fillText(text,0,0);
  ctx.restore();
}
function paintLeader(ctx,{x,y}){
  ctx.save();
  ctx.font='950 16px system-ui,sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.lineJoin='round';ctx.lineWidth=4;ctx.strokeStyle='#502c42';ctx.fillStyle='#ffdc70';
  ctx.strokeText('1등',Math.round(x),Math.round(y));
  ctx.fillText('1등',Math.round(x),Math.round(y));
  ctx.restore();
}
export function drawCourt(canvas,race,actors,ms,prediction,animationMs=ms){
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  const dpi=Math.min(devicePixelRatio||1,2);
  if(canvas.width!==Math.round(w*dpi)||canvas.height!==Math.round(h*dpi)){
    canvas.width=Math.round(w*dpi);canvas.height=Math.round(h*dpi);
  }
  const ctx=canvas.getContext('2d');
  ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,w,h);
  const {view,rim,spots,actorScale,order,drawHoop,ballR}=viewFor(w,h,race.formation);
  const reduced=motionPreference.matches;
  // Keep the near court edge from running into the result buttons on short phones.
  ctx.save();ctx.beginPath();ctx.rect(0,0,w,h-22);ctx.clip();courtPainter(ctx,view.project);ctx.restore();
  const lastGoal=race.hits.findLast(hit=>hit.at<=ms);
  const age=lastGoal?animationMs-lastGoal.at:1000;
  drawHoop(ctx,view,scene,age,reduced);
  const active=[],scores=[];
  let leaderMark=null;
  const {byId,leader}=raceHudAt(race,ms,animationMs);
  order.forEach(i=>{
    const p=race.lanes[i],feet=spots[i],{actor,height,releaseMs,color,getAura}=actors.get(p.id);
    const face=feet.x<=rim.x?1:-1;
    const scale=actorScale*(height/1.72);
    const shot=p.shots.findLast(s=>ms>=s.prepare&&ms<=s.at+150);
    const release=ms-(shot?.release??0);
    const state=!shot?'ready':release<-releaseMs?'hold':'flight';
    const pose=actor.pose(state,shot?state==='hold'?(ms-shot.prepare)*1.72:release+releaseMs:Math.max(0,ms)+i*53);
    ctx.fillStyle='#301d3255';ctx.beginPath();ctx.ellipse(feet.x,feet.y+1,scale*25,scale*6,0,0,Math.PI*2);ctx.fill();
    if(p.id===leader)paintLeadingAura(ctx,{actor,atlas:getAura(),color,feet,face,scale,pose,ms:animationMs,reduced});
    actor.draw(ctx,feet,face,scale,pose);
    const labelY=feet.y-scale*132-8;
    scores.push({x:feet.x,y:labelY,...byId.get(p.id)});
    if(p.id===leader)leaderMark={x:feet.x,y:labelY-25};
    const hand=actor.hand(feet,face,scale,pose);
    if(!shot||release<=0){
      paintBall(ctx,hand.x,hand.y,ballR,0);actor.drawGrip(ctx,feet,face,scale,pose);
    }else if(ms<=shot.at){
      const start=actor.hand(feet,face,scale,actor.pose('flight',releaseMs));
      const t=Math.min(1,release/(shot.at-shot.release));
      const x=rim.x+(shot.hit?0:shot.side*ballR*3.8),y=rim.y+(shot.hit?0:ballR*1.2);
      active.push({x:start.x+(x-start.x)*t,y:start.y+(y-start.y)*t-Math.min(75,h*.15)*4*t*(1-t),
        spin:reduced?0:-face*release/1000*ball.spinTurnsPerSecond*Math.PI*2});
    }else if(shot.hit){active.push({x:rim.x,y:rim.y+view.scale*hoop.netLengthM*(ms-shot.at)/150,spin:0});}
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='800 11px ui-monospace,monospace';
    ctx.fillStyle=p.id===prediction?'#6c4833':'#243650';
    ctx.fillRect(feet.x-9,feet.y+5,18,14);ctx.fillStyle=p.id===prediction?'#fff7a8':rgbaColors[i%rgbaColors.length];ctx.fillText(i+1,feet.x,feet.y+12);
  });
  for(const b of active)paintBall(ctx,b.x,b.y,ballR,b.spin);
  if(active.some(b=>Math.abs(b.x-rim.x)<ballR*2.5&&b.y>=rim.y-ballR))drawHoop(ctx,view,scene,age,reduced,true);
  for(const score of scores)paintScore(ctx,score,reduced);
  if(leaderMark)paintLeader(ctx,leaderMark);
}
