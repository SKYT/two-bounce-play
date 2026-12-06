// Procedural pixel sprites: bounded particle count, deterministic layers and no screen flash.
const tau=Math.PI*2;
const ease = t=>1-(1-t)**3;
const clamp = (v,a,b)=>Math.min(b,Math.max(a,v));

/**
 * @param {CanvasRenderingContext2D} ctx
 * @param {{x:number,y:number}} rim
 * @param {number} age
 * @param {ReturnType<typeof import('./goal-effects.js').goalEffect>} effect
 */
export function drawElementGoal(ctx,rim,age,effect,reduced=false) {
  if(!effect||age<0||age>=(reduced?180:effect.duration))return false;
  const t=reduced?.26:age/effect.duration,u=ease(Math.min(1,t*1.8));
  const [shade,color,hot]=effect.colors;
  ctx.save();
  ctx.translate(Math.round(rim.x/2)*2,Math.round(rim.y/2)*2);
  ctx.scale(2,2);
  ctx.globalAlpha*=reduced?.7:Math.min(1,(1-t)*3.1);
  const dot=(x,y,n,c)=>{
    ctx.fillStyle=c;ctx.fillRect(Math.round(x-n/2),Math.round(y-n/2),n,n);
  };
  const line=(a,b,n,c)=>{
    const dx=b[0]-a[0],dy=b[1]-a[1],steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
    for(let i=0;i<=steps;i++)dot(a[0]+dx*i/steps,a[1]+dy*i/steps,n,c);
  };
  const path=(points,n,c)=>{
    for(let i=1;i<points.length;i++)line(points[i-1],points[i],n,c);
  };
  const cross=(x,y,n,c)=>{
    line([x-n,y],[x+n,y],1,c);line([x,y-n],[x,y+n],1,c);dot(x,y,3,c);
  };
  if(reduced) {
    for(const s of [-1,1]){cross(s*14,0,4,color);dot(s*14,0,1,hot);}
    ctx.restore();return true;
  }
  for(const s of [-1,1]){
    switch(effect.id){
      case 'fire': {
        const flame=(len,angle)=>Array.from({length:7},(_,i)=>{
          const q=i/6;
          return [s*(10+q*(angle+8*u)+Math.sin(q*13+t*9)*q*3),-q*len*u];
        });
        for(const [len,angle] of [[32,9],[23,17],[13,3]]){
          const p=flame(len,angle);
          for(let i=1;i<p.length;i++){
            line(p[i-1],p[i],Math.max(2,9-i),shade);
            line(p[i-1],p[i],Math.max(1,6-i),color);
            if(i<=4)line(p[i-1],p[i],Math.max(1,4-i),hot);
          }
        }
        for(let j=0;j<5;j++)dot(s*(14+(j%3)*7+t*(8+j)),-4-u*(12+j*4),1+j%2,j%2?color:hot);
      } break;
      case 'lightning': {
        const p=[[9,0],[17,-6],[16,-13],[29,-14],[27,-23],[37,-27]].map(([x,y],j)=>[s*(9+(x-9)*u),y*u+(j%2?2*Math.sin(t*8):0)]);
        path(p,5,shade);path(p,3,color);path(p,1,hot);
        path([p[2],[s*(20+10*u),-6*u],[s*(28+10*u),-8*u]],2,color);
        path([p[3],[s*(27+9*u),-19*u],[s*(28+12*u),-19*u]],1,shade);
        for(let i=0;i<4;i++)dot(s*(17+i*8)*u,-i*7-3,1,i%2?hot:color);
      } break;
      case 'mist': {
        // Stepped, separate cloud puffs; low and lateral rather than fluid jets.
        for(let j=0;j<6;j++){
          const x=s*(8+(j*5+9)*u),y=8+(j%3)*4+t*6, r=3+(j%3)*2;
          for(let k=-r;k<=r;k++) {
            const h=Math.floor((r-Math.abs(k))*.7)+1;
            line([x+k,y-h],[x+k,y+h+2],1,shade);
            if(h>1)line([x+k,y-h-1],[x+k,y],1,color);
          }
          dot(x-1,y-2,2,hot);
        }
      } break;
      case 'water': {
        for(let j=0;j<5;j++){
          const x=s*(9+j*4*u),y=2+u*(9+j*4)-Math.sin(t*5+j)*2;
          line([x-s*2,y-6],[x,y],3,color);dot(x,y,3,hot);
        }
        for(let j=0;j<4;j++)dot(s*(14+5*j)*u,16-t*18+j%2*5,2,j%2?hot:color);
        line([s*8,22],[s*(8+24*u),22],2,color);
      } break;
      case 'ice': {
        for(let j=0;j<3;j++){
          const base=[s*(10+5*j),5+j*3],tip=[s*(17+j*8)*u,-(24-j*8)*u];
          const wing=[tip[0]+s*(3+j),tip[1]+6];
          path([base,tip,wing,base],3,shade);
          path([base,tip,wing],2,color);line(base,tip,1,hot);
        }
        for(let i=0;i<4;i++)dot(s*(18+i*5)*u,-16+i*8+(t>.45?t*10:0),2,i%2?color:hot);
      } break;
      case 'wind': {
        for(let j=0;j<2;j++){
          const a0=(s===1?0:Math.PI)+t*3+j*.8;
          const p=Array.from({length:23},(_,i)=>{
            const a=a0+i*.09;
            return [Math.cos(a)*(19+14*u+j*3),Math.sin(a)*(5+8*u)+j*4-2];
          });
          path(p,3,shade);path(p.slice(4,20),2,color);path(p.slice(10,17),1,hot);
        }
      } break;
      case 'earth': {
        const floor=[s*7,22];
        path([floor,[s*(13+4*u),19],[s*(18+5*u),24],[s*(26+9*u),21]],2,shade);
        path([floor,[s*(13+4*u),19],[s*(18+5*u),24]],1,color);
        for(let j=0;j<6;j++){
          const x=s*(12+j*4*u),y=19-Math.sin(clamp(t+(j%3)*.09,0,1)*Math.PI)*(9+j*4);
          dot(x,y,4+j%3,shade);dot(x-1,y-1,3+j%2,color);dot(x-2,y-2,1,hot);
        }
      } break;
      case 'forest': {
        const p=Array.from({length:16},(_,i)=>{
          const k=i/15*u;
          return [s*(9+k*28),5-k*21+Math.sin(k*10)*4];
        });
        path(p,3,shade);path(p,1,color);
        for(let j=4;j<16;j+=3){
          const [x,y]=p[j],v=j%2?-1:1;
          line([x,y],[x+s*5,y-5*v],3,color);dot(x+s*4,y-4*v,2,hot);
        }
      } break;
      case 'shadow': {
        const r=26*(1-t)+7;
        for(let j=0;j<2;j++){
          const n=r-j*5;
          path([[s*6,-n*.58],[s*n,-1],[s*6,n*.62]],j?2:3,j?color:shade);
        }
        for(let j=0;j<5;j++){
          const x=s*(14+(1-t)*(8+j*4)),y=(j-2)*(2+3*(1-t));
          line([x+s*5,y],[x,y*.8],1,j%2?color:hot);
        }
      } break;
      case 'star': {
        for(let j=0;j<5;j++){
          const x=s*(12+j*5*u),y=-19+(j*17)%36,n=2+(j%3)*u;
          cross(x,y,n+1,shade);cross(x,y,n,color);dot(x,y,2,hot);
        }
        const x=s*(17+7*u),y=-8;
        line([x-6*u,y],[x+6*u,y],2,color);line([x,y-10*u],[x,y+10*u],2,color);cross(x,y,4,hot);
      } break;
    }
  }
  ctx.restore();
  return true;
}
