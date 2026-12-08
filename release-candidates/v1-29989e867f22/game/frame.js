import {runEarlyBonus} from './run-items.js';
import {reboundOutside} from './match.js';
// Where everything is on one frame, as plain data: camera, player pose, ball, shadows, effects.
// render.js only draws what this returns, so the rules of motion can be tested in Node and a different
// renderer (PixiJS, a replay exporter) can reuse them unchanged.
import {makeProjection} from './projection.js';
import {WALL_CONTACT, techniqueProfile, defenseBand, wallProfile} from './defense.js';
import {shotGaugeFor} from './shot-gauge.js';

export const COURT_SIZE = {width: 400, height: 500};
export const ARCADE_ACTOR_SCALE = 1.15;
const mix = (a,b,t) => a + (b-a)*t;
const between = (a,b,t) => ({x:mix(a.x,b.x,t), y:mix(a.y,b.y,t)});

function madeBasket(t, end, rim, floor, netLength, diameter, scale) {
  const exit = {x:rim.x, y:rim.y+netLength};
  const impact = {x:floor.x, y:Math.max(floor.y-diameter/2,exit.y+diameter*1.2)};
  if (t <= .24) return between(rim,exit,t/.24);
  if (t <= .56) {
    const u = (t-.24)/.32;
    return between(exit,impact,u*(.45+.55*u));
  }
  const u = (t-.56)/.44;
  const p = between(impact,{x:end.x,y:end.y-diameter/2},u);
  p.y -= 4*u*(1-u)*scale*1.75;
  return p;
}

// A made basket holds still for a moment in the net, then catches up so the bounce still ends on time.
export function hitStop(elapsed, duration, holdMs) {
  if (!holdMs || elapsed <= 0) return elapsed;
  if (elapsed < holdMs) return 0;
  return Math.min(duration, (elapsed-holdMs)*duration/(duration-holdMs));
}

// When does a jump land? First moment after the highest point where the flight pose is back on the floor.
// Pose timing never changes for a loaded player, so it is worked out once per actor.
const landings = new WeakMap();
export function landingMs(actor) {
  if (!landings.has(actor)) {
    let top = 0, topAt = 0, landed = null;
    for (let t = 0; t <= 2400; t += 8) {
      const lift = actor.pose('flight',t).lift || 0;
      if (lift > top) { top = lift; topAt = t; }
      if (top > 4 && t > topAt && lift <= 1) { landed = t; break; }
    }
    landings.set(actor, landed);
  }
  return landings.get(actor);
}

// The practice wall uses the same projected hand-to-rim trajectory as the ball.
// All offsets are visual only; the original sprite pose and ball release anchor agree.
function techniquePose(pose, technique) {
  const profile=techniqueProfile(technique);
  return profile.lift===1?pose:{...pose,lift:pose.lift*profile.lift};
}
function fadeOffset(pose, face, scale, technique) {
  return -face*scale*Math.min(techniqueProfile(technique).retreat,pose.lift*.65);
}
function practiceFlight(view, spot, actor, player, scene, shot, t) {
  const feet=view.floor(spot), floor=view.project(0,scene.hoop.depthM);
  const face=feet.x>floor.x?-1:1;
  const scale=view.scale*player.heightM/player.standingPixels;
  const basePose=actor.pose('flight',player.releaseMs), technique=shot?.defense?.technique;
  const from=actor.hand(feet,face,scale,basePose);
  const actual=actor.hand({...feet,x:feet.x+fadeOffset(basePose,face,scale,technique)},face,scale,techniquePose(basePose,technique));
  const target=view.floor({x:shot?.contact??200,y:105});
  const center=between(from,{x:target.x,y:target.y-view.lift},t);
  const carry=shot?.defense?.blocked?Math.max(0,1-t/WALL_CONTACT):1-t;
  center.x+=(actual.x-from.x)*carry;center.y+=(actual.y-from.y)*carry;
  const wave=Math.sin(Math.PI*t);
  center.y-=95*wave;
  // Size-aware clearance at the existing contact instant. Adjust the smooth
  // arc/side amplitude rather than snapping the ball away from the wall.
  if(shot?.defense && !shot.defense.blocked && shot.defense.wall!=='open') {
    const d=shot.defense, wall=wallFrame(view,spot,actor,player,scene,d.wall,false);
    const k=WALL_CONTACT, w=Math.sin(Math.PI*k), radius=view.scale*scene.ball.diameterM/2;
    const point=between(actual,{x:target.x,y:target.y-view.lift},k);
    point.y-=95*w;
    if(d.technique==='fade' && d.wall==='close') {
      const side=Math.max(d.side,(wall.half+radius+3+face*(point.x-wall.x))/w);
      center.x-=face*side*wave;
      center.y-=d.arc*wave;
    } else {
      const arc=Math.max(d.arc,(point.y-wall.top+radius+3)/w);
      center.y-=arc*wave;
      center.x-=face*d.side*wave;
    }
  }
  return {center,floor:{x:mix(feet.x,target.x,t),y:mix(feet.y,target.y,t)}};
}

function wallFrame(view,spot,actor,player,scene,kind,blocked) {
  const {center,floor}=practiceFlight(view,spot,actor,player,scene,null,WALL_CONTACT);
  if(kind==='open')return null;
  const {half,rise}=wallProfile(kind);
  const top=center.y-rise;
  return {x:center.x,top,bottom:Math.max(top+32,floor.y),half,kind,blocked};
}

// actor: a loaded player (pose/hand only). reduced: prefers-reduced-motion.
export function layoutFrame({game, now, scene, rules, actor, reduced = false, size = COURT_SIZE, projectView = makeProjection, actorScale = 1}) {
  const {phase, shot, spot, band} = game;
  const fx = scene.effects || {};
  const player = scene.player;
  const raw = Math.max(0, now-game.since);
  const duration = shot?.hit ? rules.madeBounceMs : rules.missBounceMs;
  const elapsed = phase === 'bounce' && shot?.hit && !reduced ? hitStop(raw,duration,fx.hitStopMs) : raw;
  const bounce = phase === 'bounce' ? Math.min(1,elapsed/duration) : 0;
  const focus = bounce ? between(spot,shot.end,bounce) : spot;
  const view = projectView(scene,focus,size.width,size.height);
  const feet = view.floor(focus), floor = view.project(0,scene.hoop.depthM);
  const rim = {x:floor.x, y:floor.y-view.lift};
  let face = feet.x > rim.x ? -1 : 1;
  const aim = face;
  // Size the art around its foot pivot without changing world geometry or jump displacement.
  const proportion = game.defense ? 1 : actorScale;
  const scale = view.scale*player.heightM/player.standingPixels*proportion;
  const keepLift = pose => proportion===1 ? pose : {...pose,lift:pose.lift/proportion};
  const diameter = view.scale*scene.ball.diameterM, netLength = view.scale*scene.hoop.netLengthM;

  let shake = null;
  if (phase === 'bounce' && shot?.hit && fx.shake && !reduced && raw < fx.shake.ms) {
    const k = (1-raw/fx.shake.ms)*fx.shake.pixels*(shot.perfect ? 1.5 : 1);
    shake = {x:Math.round(k*Math.sin(raw*.11)), y:Math.round(k*.5*Math.cos(raw*.13))};
  }

  const rigRelease = player.releaseMs;
  const gauge = shotGaugeFor(game.shotGauge);
  const detach = gauge.detach(rigRelease);
  const lead = rigRelease-detach;
  // Spend less of the lead-in on the knee dip and reach extension sooner.
  // The curve meets the same release keyframe; after it, the rig runs at normal speed.
  const kneeBias = .45;
  const poseAt = t => {
    if (!lead || t >= detach) return t+lead;
    const u = t/detach;
    return rigRelease*(u+kneeBias*u*(1-u));
  };
  const tickAt = t => {
    if (!lead || t >= rigRelease) return t-lead;
    const v = t/rigRelease, a = 1+kneeBias;
    return detach*(2*v/(a+Math.sqrt(a*a-4*kneeBias*v)));
  };
  let poseState = phase;
  const power = phase==='hold' ? gauge.power(elapsed,game.goals,rules.chargeMs) : 0;
  let poseTime = phase === 'ready' && reduced ? 0 : phase === 'hold' && gauge.gather ?
    gauge.gather(power,player.poses.hold,rules.chargeMs) : phase === 'flight' ? poseAt(elapsed) : elapsed;
  if (phase === 'bounce' && player.poses.walk) {
    const from = view.floor(spot), to = view.floor(shot.end);
    const distanceM = Math.hypot(to.x-from.x,to.y-from.y)/view.scale;
    face = Math.abs(to.x-from.x) < 2 ? face : Math.sign(to.x-from.x);
    poseState = 'walk';
    // Match the feet to screen travel and limit cadence on long rebounds.
    const cycles = Math.min(distanceM/player.strideM,duration/380);
    poseTime = cycles*bounce*player.loopMs.walk;
  }
  const originalPose = actor.pose(poseState,poseTime);
  const technique=phase==='flight'?shot?.defense?.technique:null;
  let pose=keepLift(techniquePose(originalPose,technique));
  feet.x+=fadeOffset(originalPose,face,scale,technique);

  let center = actor.hand(feet,face,scale,pose);
  let ballFloor = null;  // where the ball's shadow falls; null while the ball is in the hands
  let ripple = null;     // net splash ring under a made basket
  let releaseCue = null;
  let trail = [];
  const timing = phase==='flight' ? shot?.gaugeTiming : null;
  if (phase === 'flight' && elapsed >= detach && shot?.defense) {
    const t=Math.min(shot.defense.blocked?WALL_CONTACT:1,(elapsed-detach)/rules.flightMs);
    const flight=practiceFlight(view,spot,actor,player,scene,shot,t);
    center=flight.center; ballFloor=flight.floor;
  } else if (phase === 'flight' && elapsed >= detach) {
    const t = Math.min(1,(elapsed-detach)/rules.flightMs);
    const from = actor.hand(feet,face,scale,keepLift(actor.pose('flight',rigRelease)));
    const target = view.floor({x:shot.contact,y:105});
    const along = u => {
      const point=between(from,{x:target.x,y:target.y-view.lift},u);
      point.y-=95*Math.sin(Math.PI*u);
      return point;
    };
    center = along(t);
    ballFloor = {x:center.x, y:mix(feet.y,target.y,t)};
    const cueAge=elapsed-detach;
    if ((timing==='timed'||timing==='perfect') && cueAge<(reduced?75:timing==='perfect'?200:110)) {
      releaseCue={...from,age:cueAge,perfect:timing==='perfect'};
      if (!reduced && timing==='perfect') trail=[36,18].filter(lag=>cueAge>=lag && cueAge<120)
        .map(lag=>({...along((cueAge-lag)/rules.flightMs),alpha:(1-cueAge/120)*(lag===18?.30:.18)}));
    }
  } else if (phase === 'bounce') {
    if (shot.hit) {
      const end = view.floor(shot.end);
      center = madeBasket(bounce,end,rim,floor,netLength,diameter,view.scale);
      ballFloor = {x:center.x, y:bounce < .56 ? floor.y : mix(floor.y,end.y,(bounce-.56)/.44)};
      if (bounce >= .56 && bounce < .76 && !reduced) {
        const p = madeBasket(.56,end,rim,floor,netLength,diameter,view.scale);
        const u = (bounce-.56)/.2;
        ripple = {x:p.x, y:p.y+diameter/2, rx:(.22+u*.7)*view.scale, ry:(.08+u*.18)*view.scale, alpha:1-u};
      }
    } else if (shot.defense?.blocked) {
      const impact=practiceFlight(view,spot,actor,player,scene,shot,WALL_CONTACT);
      const end=view.floor(shot.end);
      const ground=between(impact.floor,end,bounce);
      const first=bounce<.56, u=first?bounce/.56:(bounce-.56)/.44;
      const landing=between(impact.floor,end,.56);
      landing.y-=diameter/2;
      center=first?between(impact.center,landing,u):between(landing,{x:end.x,y:end.y-diameter/2},u);
      center.y-=(first?25:34)*Math.sin(Math.PI*u);
      ballFloor=ground;
    } else {
      center = view.floor(between({x:shot.contact,y:105},shot.end,bounce));
      ballFloor = {...center};
      const u = bounce < .56 ? bounce/.56 : (bounce-.56)/.44;
      center.y -= bounce < .56 ? view.lift*(1-u)+42*Math.sin(Math.PI*u) : 34*Math.sin(Math.PI*u);
    }
  } else if (phase === 'fumble') {
    const from = actor.hand(feet,face,scale,keepLift(actor.pose('hold',rules.chargeMs)));
    const u = Math.min(1,elapsed/rules.recoveryMs), ground = feet.y-7*scale;
    center.x = mix(from.x,feet.x+13*face*scale,u);
    center.y = u < .35 ? mix(from.y,ground,(u/.35)**2) :
      ground-scale*(u < .7 ? 15*Math.sin(Math.PI*(u-.35)/.35) : 7*Math.sin(Math.PI*(u-.7)/.3));
  }

  // Add a short visual pickup inside the existing recovery. Only roster skins
  // with an authored catch use it; timing and rebound destinations stay unchanged.
  let catchWeight=0;
  const canCatch=player.catchMs>0&&game.arcadeLives?.balls>0&&
    (phase==='fumble'||(phase==='bounce'&&!reboundOutside(shot.end)));
  if(canCatch){
    const left=(phase==='fumble'?rules.recoveryMs:duration)-raw;
    if(left<player.catchMs){
      const u=Math.max(0,Math.min(1,1-left/player.catchMs));
      catchWeight=u*u*(3-2*u);
      const catchPose=actor.pose('ready',0);
      center=between(center,actor.hand(feet,aim,scale,catchPose),catchWeight);
      if(u>=.52){pose=catchPose;face=aim;}
    }
  }

  const shadows = [];
  if (fx.shadows) {
    shadows.push({x:feet.x, y:feet.y, rx:15*scale*(1-Math.min(.4,pose.lift/80)), alpha:.32*(1-Math.min(.5,pose.lift/60))});
    if (ballFloor) {
      const height = Math.max(0, ballFloor.y-center.y);
      shadows.push({x:ballFloor.x, y:ballFloor.y, rx:diameter*.55*(1-Math.min(.5,height/260)), alpha:.26*(1-Math.min(.75,height/220))});
    }
  }

  // Landing dust: two puffs spreading from the feet for a moment after the jump comes down.
  const dust = [];
  const rigLand = landingMs(actor);
  const land = rigLand === null ? null : tickAt(rigLand);
  if (fx.dust && !reduced && land !== null) {
    const flightLength = detach+rules.flightMs*(shot?.defense?.blocked?WALL_CONTACT:1);
    const age = phase === 'flight' ? elapsed-land :
      phase === 'bounce' ? raw+flightLength-Math.min(land,flightLength) : -1;
    if (age >= 0 && age < fx.dust.ms) {
      const u = age/fx.dust.ms, at = view.floor(spot);   // stays where the jump came down
      for (const side of [-1,1]) {
        dust.push({x:at.x+side*(7+u*13)*scale, y:at.y-(1+u*3)*scale, r:(4+u*6)*scale, alpha:.55*(1-u)});
      }
    }
  }

  // A miss rattles off the rim: the hoop shivers briefly.
  let rimWobble = 0;
  if (phase === 'bounce' && shot && !shot.hit && !shot.defense?.blocked && fx.rimWobble && !reduced && raw < fx.rimWobble.ms) {
    rimWobble = Math.round(fx.rimWobble.pixels*(1-raw/fx.rimWobble.ms)*Math.sin(raw*.16));
  }

  // From the third make in a row, warm light swells behind the hoop, stronger with the streak.
  let glow = null;
  const goalAge = now-game.goalAt;
  if (fx.streakGlow && !reduced && game.streak >= fx.streakGlow.from && goalAge >= 0 && goalAge < fx.streakGlow.ms) {
    const strength = Math.min(1,(game.streak-fx.streakGlow.from+1)/3);
    glow = {x:rim.x, y:rim.y-view.scale*.6, r:view.scale*(1.2+strength*.8),
      alpha:.42*strength*Math.sin(Math.PI*goalAge/fx.streakGlow.ms)};
  }

  const ghosts = [];
  if (phase === 'flight' && fx.afterimage && !reduced && pose.lift*proportion > 6) {
    const {count, stepMs, alpha} = fx.afterimage;
    for (let k = count; k >= 1; k--) {
      const stamp = Math.max(0, elapsed-k*stepMs);
      // Once the ball leaves, a fading gather hand would appear to keep holding it.
      if ((player.shotRig || player.mannequin || player.courtWardrobe) && elapsed >= detach && stamp < detach) continue;
      const past=actor.pose('flight',poseAt(stamp));
      const ghost={pose:keepLift(techniquePose(past,technique)), alpha:alpha*(1-(k-1)/count)};
      if(technique==='fade') {
        const base=view.floor(spot);
        ghosts.push({...ghost,feet:{...base,x:base.x+fadeOffset(past,face,scale,technique)}});
      } else ghosts.push(ghost);
    }
  }

  // Backspin: the top of the ball turns away from the hoop while it flies and keeps rolling on the bounces.
  let spin = 0;
  if (!reduced && (scene.ball.spinTurnsPerSecond||0) > 0) {
    const flying = phase === 'flight' && elapsed >= detach ? elapsed-detach : 0;
    const air = phase === 'bounce' ? rules.flightMs*(shot?.defense?.blocked?WALL_CONTACT:1)+elapsed*.6 : flying;
    spin = -aim*2*Math.PI*scene.ball.spinTurnsPerSecond*Math.max(0,air)/1000;
  }

  return {
    view, feet, rim, face, scale, proportion, pose, ghosts, shadows, shake, ripple, dust, rimWobble, glow,
    wall: game.defense ? wallFrame(view,spot,actor,player,scene,phase==='flight'||phase==='bounce'?shot?.defense?.wall??game.defense.wall:game.defense.wall,phase==='bounce'&&!!shot?.defense?.blocked) : null,
    ball: {x:center.x, y:center.y, diameter, spin:spin*(1-catchWeight), floor:ballFloor},
    releaseCue, trail,
    netInFront: phase === 'bounce' && shot.hit && bounce < .32,
    // the ball is in the hands: the fingers that close over it are drawn after it
    grip: phase === 'ready' || phase === 'hold' || catchWeight>=.94 || (phase === 'flight' && elapsed < detach),
    gauge: phase==='hold' || phase==='ready' || (phase==='fumble' && raw<gauge.fumbleCueMs) ?
      {band:defenseBand(band,game.defense,rules.targetWidth), style:gauge.style,
        power: phase==='fumble'?1:power, timing:gauge.timing(phase==='fumble'?1:power,runEarlyBonus(game.runItems))} : null,
    goal: {age: now-game.goalAt, perfect: shot?.perfect}
  };
}
