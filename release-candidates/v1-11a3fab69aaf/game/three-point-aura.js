// Brightened accents from each zodiac player's costume, not from their lane or rank.
export const LEADER_AURA_COLORS=Object.freeze({
  riki:'#a7c6ff', bowen:'#ffbf70', tyra:'#ff902e', tori:'#d8a2ff',
  'dre-v':'#ffe05d', 'sera-v':'#75f1a3', rein:'#61e7df', rami:'#cbe788',
  moni:'#7bb0ff', roa:'#ff6958', cody:'#ff9b80', pio:'#ff95bd'
});
const offsets=[[1,0],[-1,0],[0,1],[0,-1],[.707,.707],[.707,-.707],[-.707,.707],[-.707,-.707]];

export function prepareAuraAtlas(original,color){
  const stencil=document.createElement('canvas');
  stencil.width=original.width;stencil.height=original.height;
  const pen=stencil.getContext('2d');
  pen.drawImage(original,0,0);
  pen.globalCompositeOperation='source-in';
  pen.fillStyle=color;
  pen.fillRect(0,0,stencil.width,stencil.height);
  return stencil;
}

export function paintLeadingAura(ctx,{actor,atlas,color,feet,face,scale,pose,ms,reduced}){
  const breath=reduced?.45:(1+Math.sin(ms/1520*2*Math.PI))/2;
  const edge=Math.min(3.3,Math.max(2.2,scale*3.6))+.35*breath;
  ctx.save();
  // Native shadow plus a bright edge using precisely the current frame's alpha.
  // This draws behind the same pose, so no painted color reaches the original sprite.
  if(!reduced){
    ctx.shadowColor=color;
    ctx.shadowBlur=(8+4*breath)*Math.abs(ctx.getTransform().a);
    ctx.globalAlpha=.6+.16*breath;
    actor.draw(ctx,feet,face,scale,pose,atlas);
    ctx.shadowBlur=0;
    ctx.shadowColor='transparent';
  }
  ctx.globalAlpha=.81+.12*breath;
  for(const [dx,dy] of offsets){
    actor.draw(ctx,{x:feet.x+dx*edge,y:feet.y+dy*edge},face,scale,pose,atlas);
  }
  ctx.restore();
}
