import {goalEffect,goalMilestone} from './goal-effects.js';
import {fitCanvas} from './canvas-resolution.js';
import {loadPlayer} from './player-renderer.js';
import {createBallSprite} from './art/ball.js';
import {createCourtPainter} from './art/court.js';
import {createProjectionCache} from './projection.js';
import {createHoopLayer} from './art/hoop.js';

import {layoutFrame, COURT_SIZE} from './frame.js';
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

function drawGoal(ctx, rim, age, perfect, reduced, theme = null, milestone = false, preview = false) {
  const t = age/570;
  if (t >= 1) return;
  ctx.save();
  if (!reduced && t > .30) {
    ctx.save();
    ctx.globalAlpha = .62*(1-t);
    ctx.strokeStyle = theme?.color || (preview&&!perfect?'#fff4ce':'#ffe375');
    ctx.lineWidth = milestone?5:4;
    for(let n=0;n<(milestone?theme?.rings||1:1);n++) {
      const angle=t*3+n*Math.PI/2;
      ctx.beginPath();
      ctx.arc(rim.x,rim.y,16+42*t+n*7,theme?.shape==='arc'?angle:0,theme?.shape==='arc'?angle+Math.PI*1.35:Math.PI*2);
      ctx.stroke();
    }
    const dots=theme?.dots??20;
    for (let i=0; i<dots; i++) {
      const a=theme?.shape==='crown'?Math.PI+i*Math.PI/dots:i*Math.PI*2/dots;
      const r=18+t*(i%2?(theme?.shape==='ray'?64:56):38);
      ctx.fillStyle=i%2?'#fff4ce':theme?.color|| (preview&&!perfect?'#fff4ce':'#ffc158');
      ctx.beginPath();
      ctx.arc(rim.x+Math.cos(a)*r,rim.y+Math.sin(a)*r,3,0,Math.PI*2);
      ctx.fill();
    }
    ctx.restore();
  }
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui';
  ctx.fillStyle = preview&&perfect ? '#ffe58b' : '#fff4ce';
  ctx.fillText(perfect ? 'PERFECT' : '골!',rim.x,rim.y-32);
  ctx.restore();
}

export async function createRenderer(canvas, scene, rules) {
  const ctx = canvas.getContext('2d');
  const actor = await loadPlayer(scene.player);
  const ball = createBallSprite(scene.ball);
  const drawHoop = createHoopLayer(width,height);
  const drawCourt = createCourtPainter(scene.court,scene.hoop.depthM);
  const projectView = createProjectionCache();
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  canvas.style.backgroundColor = scene.court.floor;
  // Left-handed players use the right-handed art mirrored together with the whole court (hoop on the left).
  // A mirrored right-hander is a left-hander, so no extra sprites are needed. Text is drawn unmirrored.
  const mirror = scene.player.hand === 'left';

  return function draw(game, now, markNextSpot = false, preview = false) {
    const reduced = motion.matches;
    const f = layoutFrame({game, now, scene, rules, actor, reduced, projectView});
    fitCanvas(canvas, width, height, ctx);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0,0,width,height);
    if (f.shake) ctx.translate(f.shake.x,f.shake.y);
    if (mirror) ctx.transform(-1,0,0,1,width,0);
    drawCourt(ctx,f.view.project);
    if (f.glow) {
      const g = ctx.createRadialGradient(f.glow.x,f.glow.y,0,f.glow.x,f.glow.y,f.glow.r);
      g.addColorStop(0,`rgba(255,214,140,${f.glow.alpha})`);
      g.addColorStop(1,'rgba(255,214,140,0)');
      ctx.fillStyle = g;
      ctx.fillRect(f.glow.x-f.glow.r,f.glow.y-f.glow.r,f.glow.r*2,f.glow.r*2);
    }
    ctx.save();
    ctx.translate(0,f.rimWobble);
    drawHoop(ctx,f.view,scene,f.goal.age,reduced);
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
    const {x, y, diameter, spin} = f.ball;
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
    if (f.netInFront) drawHoop(ctx,f.view,scene,f.goal.age,reduced,true);
    if (f.gauge) gauge(ctx,f.feet,f.gauge.band,f.gauge.power);
    if (mirror) ctx.transform(-1,0,0,1,width,0);
    drawGoal(ctx,mirror ? {...f.rim, x: width-f.rim.x} : f.rim,f.goal.age,f.goal.perfect,reduced,
      preview?goalEffect(game.goals):null,preview&&goalMilestone(game.goals),preview);
  };
}
