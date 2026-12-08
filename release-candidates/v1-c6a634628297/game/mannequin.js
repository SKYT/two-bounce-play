// The inspection view uses the exact joints baked into the outfit UV map.
let visible = false;
export function enableMannequinReview(header, onToggle) {
  visible = true;
  const toggle = document.createElement('button');
  toggle.type = 'button';
  function refresh() {
    toggle.textContent = visible ? '스킨 보기' : '마네킹 보기';
  }
  toggle.onclick = () => { visible = !visible; refresh(); onToggle(); };
  refresh();
  header.append(toggle);
}
export function showingMannequin() { return visible; }

function disc(ctx, point, radius, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(point[0], point[1], radius, 0, 2*Math.PI);
  ctx.fill();
}

function limb(ctx, chain, widths, color, joints) {
  ctx.lineCap = 'round';
  for (let i = 1; i < chain.length; i++) {
    ctx.strokeStyle = color;
    ctx.lineWidth = widths[i - 1];
    ctx.beginPath();
    ctx.moveTo(...chain[i-1]);
    ctx.lineTo(...chain[i]);
    ctx.stroke();
  }
  if (joints) for (const point of chain.slice(0,-1)) disc(ctx,point,1.25,joints);
}

function foot(ctx, ankle, color) {
  limb(ctx, [ankle,[ankle[0]+.5,ankle[1]+4],[ankle[0]+6,ankle[1]+5]], [4.5,4],color);
}

export function drawMannequin(ctx, rig, cell, gray = false) {
  const f = rig.frames[cell], w = rig.width;
  const far = gray ? '#777' : '#698887', near = gray ? '#bdbdbd' : '#d8e5dc', edge = gray ? '#666' : '#52706e';
  const armWidths = [6*w,4.6*w,4*w], legWidths = [10*w,6*w];
  limb(ctx,f.farLeg,legWidths,far);
  foot(ctx,f.farLeg[2],far);
  limb(ctx,f.guide,armWidths,far,gray ? '#969696' : '#b2c6bc');
  const shoulder = f.shoot[0], other = f.guide[0];
  const neck = [(shoulder[0]+other[0])/2,(shoulder[1]+other[1])/2-3];
  limb(ctx,[f.pelvis,neck],[13*w],near);
  limb(ctx,[shoulder,other],[7*w],near);
  limb(ctx,[f.pelvis,f.nearLeg[0]],[10*w],near);
  limb(ctx,[neck,f.head],[5*w],near);
  limb(ctx,f.nearLeg,legWidths,near,edge);
  foot(ctx,f.nearLeg[2],near);
  ctx.fillStyle = near;
  ctx.beginPath();
  ctx.ellipse(f.head[0],f.head[1],6.5*w,8*w,.05,0,2*Math.PI);
  ctx.fill();
  if (!gray) disc(ctx,[f.head[0]+5*w,f.head[1]-1],1.1,edge);
  limb(ctx,f.shoot,armWidths,gray ? '#aaa' : '#b8cfc6',edge);
}

const dist=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1]);
const segmentDistance=(center,a,b)=>{
  const dx=b[0]-a[0],dy=b[1]-a[1];
  const u=Math.max(0,Math.min(1,((center[0]-a[0])*dx+(center[1]-a[1])*dy)/(dx*dx+dy*dy)));
  return dist(center,[a[0]+u*dx,a[1]+u*dy]);
};
// Keep both segment lengths and the palm length from the original rig. Search
// a contact angle instead of stretching a link or drawing it through the ball.
export function solveMannequinContact(chain,center,radius,otherTip=null,preferredAngle=null){
  const [shoulder,oldElbow,oldWrist,oldTip]=chain;
  if(dist(center,oldTip)>radius+8)return null; // already released guide hand
  const upper=dist(shoulder,oldElbow),lower=dist(oldElbow,oldWrist),palm=dist(oldWrist,oldTip);
  const start=Math.atan2(oldTip[1]-center[1],oldTip[0]-center[0]);
  const sign=(oldWrist[0]-shoulder[0])*(oldElbow[1]-shoulder[1])-(oldWrist[1]-shoulder[1])*(oldElbow[0]-shoulder[0])<0?-1:1;
  let best=null, cost=Infinity;
  for(let i=-60;i<60;i++)for(let j=-7;j<=7;j++){
    const angle=(preferredAngle??start)+i*Math.PI/60, vx=Math.cos(angle),vy=Math.sin(angle);
    const tip=[center[0]+vx*(radius+.75),center[1]+vy*(radius+.75)];
    const palmAngle=angle+j*Math.PI/16;
    if(otherTip&&dist(tip,otherTip)<5.5)continue;
    const wrist=[tip[0]+Math.cos(palmAngle)*palm,tip[1]+Math.sin(palmAngle)*palm], d=dist(shoulder,wrist);
    if(d>=upper+lower || d<=Math.abs(upper-lower))continue;
    const ux=(wrist[0]-shoulder[0])/d,uy=(wrist[1]-shoulder[1])/d;
    const a=(upper*upper-lower*lower+d*d)/(2*d), h=sign*Math.sqrt(Math.max(0,upper*upper-a*a));
    const elbow=[shoulder[0]+ux*a-uy*h,shoulder[1]+uy*a+ux*h];
    const farShoulderBehind=dist(center,shoulder)<radius+.75;
    if((!farShoulderBehind&&segmentDistance(center,shoulder,elbow)<radius+.75)||segmentDistance(center,elbow,wrist)<radius+.75)continue;
    const error=dist(tip,oldTip)+dist(wrist,oldWrist)+.45*dist(elbow,oldElbow)+.10*Math.abs(j)+(preferredAngle===null?0:Math.abs(i)*3);
    if(error<cost){best=[shoulder,elbow,wrist,tip];cost=error;}
  }
  return best;
}
export function grayMannequinRig(rig,hands,radius){
  return {...rig,frames:rig.frames.map((frame,cell)=>{
    if(!frame.contact)return frame;
    const center=hands[cell];
    const shoot=solveMannequinContact(frame.shoot,center,radius);
    const guide=solveMannequinContact(frame.guide,center,radius,shoot?.[3],cell<2?-35*Math.PI/180:null);
    return {...frame,shoot:shoot??frame.shoot,guide:guide??frame.guide,nearContact:!!shoot};
  })};
}
export function drawMannequinGrip(ctx,frame,center,radius){
  if(!frame.nearContact)return;
  ctx.save();
  // Redraw only the near palm. This clip keeps the overlap within the outer
  // two pixels of the ball rather than laying an arm across the center.
  ctx.beginPath();
  ctx.rect(0,0,128,128);
  ctx.arc(center[0],center[1],radius-1.4,0,Math.PI*2);
  ctx.clip('evenodd');
  limb(ctx,frame.shoot.slice(2),[4],'#aaa');
  ctx.restore();
}
