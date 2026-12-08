// Pixel effects anchored to the same world-space circle as the hoop art.
const tau=2*Math.PI;
const turn=Math.PI/12;
const ease=t=>1-(1-t)**3;

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{project:(x:number,y:number)=>{x:number,y:number},lift:number}} view
 * @param {{depthM:number,radiusM:number}} hoop
 * @param {number} age
 * @param {ReturnType<typeof import('./goal-effects.js').goalEffect>} effect
 * @param {boolean} [reduced]
 * @param {number|null} [nearAngle] Camera angle: repaint only the near rim, not particles.
 */
export function drawElementGoal(ctx,view,hoop,age,effect,reduced=false,nearAngle=null) {
  if(!effect||age<0||age>=(reduced?180:effect.duration))return false;
  const t=reduced?0:age/effect.duration,u=ease(Math.min(1,t*1.42));
  const [shade,color,hot]=effect.colors;
  const center=view.project(0,hoop.depthM);
  const point=(a,r=1)=>{
    const p=view.project(Math.cos(a)*hoop.radiusM*r,hoop.depthM+Math.sin(a)*hoop.radiusM*r);
    return {x:p.x,y:p.y-view.lift};
  };
  const dot=(x,y,c)=>{
    ctx.fillStyle=c;
    ctx.fillRect(Math.floor(x/2)*2,Math.floor(y/2)*2,2,2);
  };
  const line=(a,b,c)=>{
    const steps=Math.max(1,Math.ceil(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))/1.3));
    for(let i=0;i<=steps;i++)dot(a.x+(b.x-a.x)*i/steps,a.y+(b.y-a.y)*i/steps,c);
  };
  const arc=(start,count,color,r=1)=>{
    for(let i=0;i<count;i++){
      const a=start+i*turn,b=a+turn;
      if(nearAngle===null){line(point(a,r),point(b,r),color);continue;}
      // Same near half as art/hoop.js: angles [-camera, π-camera], modulo 2π.
      const first=Math.floor((a+nearAngle)/tau);
      for(let lap=first;lap<=first+1;lap++){
        const edge=lap*tau-nearAngle;
        const from=Math.max(a,edge),to=Math.min(b,edge+Math.PI);
        if(to>from)line(point(from,r),point(to,r),color);
      }
    }
  };
  const cross=(p,n,c)=>{
    line({x:p.x-n,y:p.y},{x:p.x+n,y:p.y},c);
    line({x:p.x,y:p.y-n},{x:p.x,y:p.y+n},c);
  };
  ctx.save();
  const alpha=ctx.globalAlpha;
  const fade=reduced?.75:Math.min(1,(1-t)*3.3);
  // A thin, open ring exactly overlays the physical rim. Draw before the ball.
  ctx.globalAlpha=alpha*fade*(reduced?1:.88-.35*t);
  arc(0,24,color);
  if(reduced){ctx.restore();return true;}

  // One sweep around the rim, then the fixed ring fades in place.
  ctx.globalAlpha=alpha*fade;
  const start=-Math.PI/2+Math.min(1,t*2.2)*tau;
  arc(start,7,hot);
  if(nearAngle!==null){ctx.restore();return true;}
  ctx.globalAlpha=alpha*fade*.74;
  arc(start-turn*3,5,shade,1.14);
  ctx.globalAlpha=alpha*fade;

  // Four points at the sides leave the basket's mouth and net readable.
  // Start at the real rim; all sparks travel outwards, not through the basket.
  const side=Math.atan2(
    view.project(0,hoop.depthM+1).x-center.x,
    view.project(1,hoop.depthM).x-center.x
  );
  for(let i=0;i<4;i++){
    const a=side+(i<2?0:Math.PI)+(i%2===0?-.48:.48);
    const p=point(a),s=p.x<center.x?-1:1,q=i%2===0?1:-1;
    const out=(d,h)=>({x:p.x+s*d*u,y:p.y+h*u});
    const pix=(d,h,c)=>{const v=out(d,h);dot(v.x,v.y,c);};
    switch(effect.id){
      case 'fire': {
        const tip=out(10+3*q,-17+3*q),bend=out(9,-7),mid=out(4,-5);
        line(p,bend,shade);line(bend,tip,color);line(p,mid,hot);line(mid,out(6,-11),hot);
        pix(16+q,-22,color);
      } break;
      case 'lightning': {
        const b=out(6,3*q),c=out(9,-5),d=out(17,-3+4*q),e=out(21,-10+3*q);
        line(p,b,hot);line(b,c,hot);line(c,d,color);line(d,e,hot);line(c,out(17,5),shade);
      } break;
      case 'mist':
        for(let j=1;j<=3;j++){
          const m=out(j*6,1+q*2+j*1.4);
          line({x:m.x-2,y:m.y+1},{x:m.x+2,y:m.y+1},shade);
          line({x:m.x-2,y:m.y-1},{x:m.x+2,y:m.y-1},j===1?hot:color);
        }
        break;
      case 'water':
        for(let j=1;j<=3;j++){
          const d=4+j*4,h=3+j*j+2*q;
          line(out(d-2,h-5),out(d,h),color);pix(d,h,hot);
        }
        break;
      case 'ice': {
        const tip=out(10+2*q,-13),base=out(8,2),edge=out(14,-5);
        line(p,tip,hot);line(tip,edge,color);line(edge,base,color);line(base,p,shade);
        pix(16+q,2,hot);
      } break;
      case 'wind':
        if(i%2===0){
          arc(a+q*t*2,9,color,1+u*.52);
          arc(a+.30+q*t*2,4,hot,1+u*.65);
        }
        break;
      case 'earth':
        for(let j=1;j<=3;j++){
          const d=4+j*4,h=-(8-2*j)*Math.sin(t*Math.PI)+j+2*q;
          const k=out(d,h);
          ctx.fillStyle=shade;ctx.fillRect(Math.floor(k.x/2)*2,Math.floor(k.y/2)*2,4,4);
          pix(d,h,hot);
        }
        break;
      case 'forest': {
        const b=out(5,-3),c=out(10,-6),d=out(14,-13+q*3);
        line(p,b,color);line(b,c,color);line(c,d,color);
        line(b,out(11,2),shade);line(c,out(8,-12),hot);pix(15,-14+q*3,hot);
      } break;
      case 'shadow': {
        const b=out(13,-2),c=out(20,-1);
        line(out(6,-9+q),b,color);line(b,out(6,8+q),shade);
        line(c,out(24,3*q),shade);
      } break;
      case 'star':
        cross(out(8,-7+q*4),2,color);
        cross(out(15,-12+q*7),3,hot);
        pix(21,1+q*6,color);
        break;
    }
  }
  ctx.restore();
  return true;
}
