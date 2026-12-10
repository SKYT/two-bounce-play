import {asset} from './version.js';
import {COIN_BALL_COLOR} from './coin-ball.js';
import {goalEffect,goalMilestone} from './goal-effects.js';
import {drawElementGoal} from './goal-fx-render.js';
import {fitCanvas,fitArcadeCanvas} from './canvas-resolution.js';
import {loadPlayer} from './player-renderer.js';
import {createBallSprite} from './art/ball.js';
import {createCourtPainter} from './art/court.js';
import {createProjectionCache} from './projection.js';
import {createHoopLayer} from './art/hoop.js';

import {layoutFrame, COURT_SIZE, ARCADE_ACTOR_SCALE} from './frame.js';
export {hitStop} from './frame.js';

const {width, height} = COURT_SIZE;

function shadow(ctx, x, y, rx, alpha) {
  if (alpha <= 0 || rx <= 0) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#061615';
  ctx.beginPath();
  ctx.ellipse(x, y, rx, rx*.34, 0, 0, Math.PI*2);
  ctx.fill();
  ctx.restore();
}

// Translucent prototype wall: art-independent and rendered in the same
// mirrored court transform as the ball and player.
function drawWall(ctx,wall) {
  if(!wall)return;
  const x=wall.x-wall.half,w=wall.half*2,h=wall.bottom-wall.top;
  ctx.save();
  ctx.fillStyle=wall.blocked?'rgba(255,104,91,.40)':'rgba(110,211,229,.22)';
  ctx.strokeStyle=wall.blocked?'#ff9a83':'#87d9e7';
  ctx.lineWidth=2;
  ctx.fillRect(x,wall.top,w,h);
  ctx.strokeRect(x,wall.top,w,h);
  ctx.beginPath();ctx.moveTo(x,wall.top+5);ctx.lineTo(x+w,wall.top+5);
  if(wall.kind==='double') {ctx.moveTo(wall.x,wall.top);ctx.lineTo(wall.x,wall.bottom);}
  ctx.stroke();
  ctx.restore();
}

function gauge(ctx, feet, band, power) {
  const x = feet.x > 320 ? feet.x-34 : feet.x+26, y = feet.y-80;
  ctx.fillStyle = '#123a39';
  ctx.fillRect(x,y,14,74);
  ctx.fillStyle = '#99f1aa';
  ctx.fillRect(x,y+74*(1-band.high),14,74*(band.high-band.low));
  const level = y+74*(1-power);
  ctx.strokeStyle = 'white';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(x-3,level);
  ctx.lineTo(x+17,level);
  ctx.stroke();
}

function drawRhythmGauge(ctx, feet, {power,timing}, proportion=1) {
  const h=88,w=9,x=Math.max(6,Math.min(width-w-6,feet.x>320?feet.x-30*proportion:feet.x+27*proportion));
  const y=Math.max(8,Math.min(height-h-8,feet.y-h-12*proportion));
  ctx.fillStyle='#0c3031';
  ctx.fillRect(x,y,w,h);
  const fill=Math.round(h*power);
  ctx.fillStyle=timing==='late'?'#ed4d59':timing==='perfect'?'#a2ff8d':timing==='timed'?'#3bd979':'#d5ac61';
  ctx.fillRect(x,y+h-fill,w,fill);
}

// Gauge renderers are display-only; a new shape can reuse any timing profile.
/** @type {Record<string,(ctx:CanvasRenderingContext2D, feet:{x:number,y:number}, state:{band:{low:number,high:number},power:number,timing:string|null},proportion?:number)=>void>} */
const gaugePainters = {
  'classic-bar': (ctx,feet,state)=>gauge(ctx,feet,state.band,state.power),
  'rhythm-bar': drawRhythmGauge
};

function drawReleaseCue(ctx,cue,radius,reduced) {
  const duration=reduced?75:cue.perfect?200:110;
  const u=cue.age/duration;
  const count=reduced?4:cue.perfect?8:4;
  ctx.save();
  ctx.globalAlpha=reduced?.92:1-u;
  for(let i=0;i<count;i++){
    const a=(i+.5)*2*Math.PI/count;
    const distance=radius+(reduced?4:3+u*(cue.perfect?21:9));
    const size=cue.perfect&&i%2===0?4:3;
    ctx.fillStyle=cue.perfect?(i%2===0?'#cbff9b':'#64ee83'):'#fff6e4';
    ctx.fillRect(Math.round(cue.x+Math.cos(a)*distance-size/2),Math.round(cue.y+Math.sin(a)*distance-size/2),size,size);
  }
  ctx.restore();
}

function drawGoal(ctx, rim, age, perfect, reduced, label=true) {
  const t = age/570;
  if (t >= 1) return;
  ctx.save();
  if (!reduced && t > .30) {
    ctx.save();
    ctx.globalAlpha = .62*(1-t);
    ctx.strokeStyle = '#ffe375';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(rim.x,rim.y,16+42*t,0,Math.PI*2);
    ctx.stroke();
    for (let i=0; i<20; i++) {
      const a = i*Math.PI/10, r = 18+t*(i%2 ? 56 : 38);
      ctx.fillStyle = i%2 ? '#fff4ce' : '#ffc158';
      ctx.beginPath();
      ctx.arc(rim.x+Math.cos(a)*r,rim.y+Math.sin(a)*r,3,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  if(!label){ctx.restore();return;}
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui';
  ctx.fillStyle = '#fff4ce';
  ctx.fillText(perfect ? 'PERFECT' : '골!',rim.x,rim.y-32);
  ctx.restore();
}


const comboPixels={"0":[14,17,19,21,25,17,14],"1":[4,12,4,4,4,4,14],"2":[14,17,1,6,8,16,31],"3":[30,1,1,14,1,1,30],"4":[2,6,10,18,31,2,2],"5":[31,16,16,30,1,1,30],"6":[14,16,16,30,17,17,14],"7":[31,1,2,4,8,8,8],"8":[14,17,17,14,17,17,14],"9":[14,17,17,15,1,1,14],"C":[15,16,16,16,16,16,15],"O":[14,17,17,17,17,17,14],"M":[17,27,21,21,17,17,17],"B":[30,17,17,30,17,17,30],"A":[14,17,17,31,17,17,17],"X":[17,17,10,4,10,17,17]};
function pixelLabel(ctx,value,x,y,size,color){
  for(const [dx,dy,fill] of [[0,2,'#35223b'],[2,3,'#35223b'],[0,0,color]]){
    ctx.fillStyle=fill;
    for(let i=0;i<value.length;i++)for(let r=0;r<7;r++)for(let c=0;c<5;c++){
      if(comboPixels[value[i]][r]&(16>>c))ctx.fillRect(Math.round(x+(i*6+c)*size+dx),Math.round(y+r*size+dy),size,size);
    }
  }
}

function drawArcadeCombo(ctx,view,style,mirror,age,streak,max,reduced){
  const duration=reduced?580:880;
  if(age<0||age>=duration||!streak)return;
  const front=style.depthM-style.radiusM-.10;
  const board=view.project(0,front);
  const x=Math.max(63,Math.min(width-63,mirror?width-board.x:board.x));
  const lift=reduced?12:5+37*(1-(1-age/duration)**2);
  const y=Math.max(35,board.y-style.boardTopM*view.lift/style.heightM-26-lift);
  const n=String(streak),numSize=4,captionSize=2,captionWidth=29*captionSize;
  const digitWidth=(n.length*6-1)*numSize;
  const left=x-(digitWidth+6+captionWidth)/2;
  const color=max?'#ffd56b':'#fff8db';
  ctx.save();
  ctx.globalAlpha=reduced?1:Math.min(1,(duration-age)/240);
  pixelLabel(ctx,n,left,y,numSize,color);
  pixelLabel(ctx,'COMBO',left+digitWidth+6,y+13,captionSize,color);
  if(max)pixelLabel(ctx,'MAX',x-25,y-24,3,'#fff0a3');
  if(!reduced&&age<470){
    ctx.fillStyle=max?'#ffda78':'#e1fff5';
    const travel=age*.064;
    for(let i=0;i<(max?7:3);i++){
      const a=(i+.37)*2*Math.PI/(max?7:3);
      const sx=Math.round(x+Math.cos(a)*(54+travel)), sy=Math.round(y+8+Math.sin(a)*(12+travel*.42));
      ctx.fillRect(sx-3,sy,7,2);ctx.fillRect(sx,sy-3,2,7);
    }
  }
  ctx.restore();
}

export const selectArcadeActorScale=(player,arcade)=>arcade?(player?.arcadeActorScale??ARCADE_ACTOR_SCALE):1;
export async function createRenderer(canvas, scene, rules, arcade=false, actorScale=selectArcadeActorScale(scene.player,arcade)) {
  const ctx = canvas.getContext('2d');
  const actor = await loadPlayer(scene.player);
  const normalBall=createBallSprite(scene.ball);
  let coinBall=null;
  const drawHoop = createHoopLayer(width,height);
  const courtStyle=arcade ? {...scene.court,line:'#fff0cf',lineWidth:2.1,key:'#7138293a'} : scene.court;
  const hoopScene=arcade ? {...scene,hoop:{...scene.hoop,edge:'#253e58',board:'#f3ddc3',rim:'#ff7840',pad:'#3555a3'}} : scene;
  const drawCourt = createCourtPainter(courtStyle,scene.hoop.depthM);
  const projectView = createProjectionCache();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  canvas.style.backgroundColor = arcade ? 'transparent' : scene.court.floor;
  // Left-handed players use the right-handed art mirrored together with the whole court (hoop on the left).
  // A mirrored right-hander is a left-hander, so no extra sprites are needed. Text is drawn unmirrored.
  const mirror = scene.player.hand === 'left';

  return function draw(game, now, markNextSpot = false, elementFX = false, arcadeCombo = false) {
    const reduced = motion.matches;
    const f = layoutFrame({game, now, scene, rules, actor, reduced, projectView, actorScale});
    const viewport=arcade?fitArcadeCanvas(canvas,width,height,ctx):null;
    if(!viewport){
      fitCanvas(canvas,width,height,ctx);
      ctx.clearRect(0,0,width,height);
    }
    ctx.imageSmoothingEnabled = false;
    if(viewport){
      ctx.save();
      ctx.beginPath();
      ctx.rect(viewport.left-8,viewport.top-2,viewport.width+16,viewport.height+12);
      ctx.clip();
    }
    if (f.shake) ctx.translate(f.shake.x,f.shake.y);
    if (mirror) ctx.transform(-1,0,0,1,width,0);
    drawCourt(ctx,f.view.project);
    if(viewport) {
      ctx.restore();
      if(f.shake) ctx.translate(f.shake.x,f.shake.y);
      if(mirror) ctx.transform(-1,0,0,1,width,0);
    }
    if (f.glow) {
      const g = ctx.createRadialGradient(f.glow.x,f.glow.y,0,f.glow.x,f.glow.y,f.glow.r);
      g.addColorStop(0,`rgba(255,214,140,${f.glow.alpha})`);
      g.addColorStop(1,'rgba(255,214,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(f.glow.x-f.glow.r,f.glow.y-f.glow.r,f.glow.r*2,f.glow.r*2);
    }
    ctx.save();
    ctx.translate(0,f.rimWobble);
    drawHoop(ctx,f.view,hoopScene,f.goal.age,reduced);
    const effect=elementFX && goalMilestone(game.goals) ? goalEffect(game.goals) : null;
    if(effect) drawElementGoal(ctx,f.view,scene.hoop,f.goal.age,effect,reduced);
    ctx.restore();
    if (f.ripple) {
      ctx.save();
      ctx.globalAlpha = f.ripple.alpha;
      ctx.strokeStyle = '#fff0c4';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(f.ripple.x,f.ripple.y,f.ripple.rx,f.ripple.ry,0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }
    if (markNextSpot && game.phase === 'ready') {
      const point = f.view.floor(game.spot);
      ctx.save();
      ctx.strokeStyle = '#ffcc76';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(point.x,point.y,22,7,0,0,Math.PI*2);
      ctx.stroke();
      ctx.restore();
    }
    drawWall(ctx,f.wall);
    for (const s of f.shadows) shadow(ctx,s.x,s.y,s.rx,s.alpha);
    for (const d of f.dust) {
      ctx.save();
      ctx.globalAlpha = d.alpha;
      ctx.fillStyle = '#ece6d2';
      ctx.beginPath();
      ctx.ellipse(d.x,d.y,d.r,d.r*.55,0,0,Math.PI*2);
      ctx.fill();
      ctx.restore();
    }
    for (const ghost of f.ghosts) {
      ctx.save();
      ctx.globalAlpha = ghost.alpha;
      actor.draw(ctx,'feet' in ghost ? ghost.feet : f.feet,f.face,f.scale,ghost.pose);
      ctx.restore();
    }
    actor.draw(ctx,f.feet,f.face,f.scale,f.pose);
    const ball=game.coinBallAt==null?normalBall:(coinBall??=createBallSprite({...scene.ball,...COIN_BALL_COLOR,
      sprite:asset('./art/coin-ball.webp',import.meta.url)}));
    const {x, y, diameter, spin} = f.ball;
    for(const ghost of f.trail){
      const d=diameter*.62;
      ctx.save();ctx.globalAlpha=ghost.alpha;
      ctx.drawImage(ball,ghost.x-d/2,ghost.y-d/2,d,d);ctx.restore();
    }
    if(f.releaseCue)drawReleaseCue(ctx,f.releaseCue,diameter/2,reduced);
    if (spin) {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(spin);
      ctx.drawImage(ball,-diameter/2,-diameter/2,diameter,diameter);
      ctx.restore();
    } else {
      ctx.drawImage(ball,x-diameter/2,y-diameter/2,diameter,diameter);
    }
    if (f.grip) actor.drawGrip(ctx,f.feet,f.face,f.scale,f.pose);
    if (f.netInFront) {
      drawHoop(ctx,f.view,hoopScene,f.goal.age,reduced,true);
      // The foreground net redraw includes its orange rim. Repaint just that
      // half-ring over the same stroke so the highlight remains continuous.
      if(effect) drawElementGoal(ctx,f.view,scene.hoop,f.goal.age,effect,reduced,scene.camera.angle);
    }
    if (f.gauge) (gaugePainters[f.gauge.style] ?? gaugePainters['classic-bar'])(ctx,f.feet,f.gauge,f.proportion);
    if (mirror) ctx.transform(-1,0,0,1,width,0);
    const fxRim=mirror ? {...f.rim,x:width-f.rim.x} : f.rim;
    if (!effect) drawGoal(ctx,fxRim,f.goal.age,f.goal.perfect,reduced,!arcadeCombo);
    if(arcadeCombo)drawArcadeCombo(ctx,f.view,scene.hoop,mirror,f.goal.age,game.streak,!!game.comboMax,reduced);
  };
}
