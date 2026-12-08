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

export function drawMannequin(ctx, rig, cell) {
  const f = rig.frames[cell], w = rig.width;
  const far = '#698887', near = '#d8e5dc', edge = '#52706e';
  const armWidths = [6*w,4.6*w,4*w], legWidths = [10*w,6*w];
  limb(ctx,f.farLeg,legWidths,far);
  foot(ctx,f.farLeg[2],far);
  limb(ctx,f.guide,armWidths,far,'#b2c6bc');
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
  disc(ctx,[f.head[0]+5*w,f.head[1]-1],1.1,edge);
  limb(ctx,f.shoot,armWidths,'#b8cfc6',edge);
}
