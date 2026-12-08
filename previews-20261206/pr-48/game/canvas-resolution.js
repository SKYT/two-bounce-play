// Match the display pixel grid when possible; logical game coordinates stay constant.
export function fitCanvas(canvas, width, height, ctx = canvas.getContext('2d')) {
  const density = window.devicePixelRatio || 1;
  const pixels = Math.max(1, Math.min(width * 4, Math.round(canvas.clientWidth * density)));
  const rows = Math.max(1, Math.round(pixels * height / width));
  if (canvas.width !== pixels || canvas.height !== rows) {
    canvas.width = pixels;
    canvas.height = rows;
  }
  ctx.setTransform(pixels / width, 0, 0, rows / height, 0, 0);
}

// Keep actor, rim and ball on the same uniform scale, while extending the
// canvas around the safe play rectangle. Screen decoration may fill the edges.
export function arcadeViewport(cssW,cssH,width,height,dpr=1,safeTop=0,safeBottom=0) {
  const w=Math.max(1,cssW),h=Math.max(1,cssH);
  const density=Math.min(dpr,3,1800/Math.max(w,h));
  const columns=Math.max(1,Math.round(w*density)), rows=Math.max(1,Math.round(h*density));
  const wide=w/h>=1.2;
  const top=safeTop+(wide?27:52);
  const bottom=safeBottom+(wide?27:62);
  const cssScale=Math.min(w/width,Math.max(1,h-top-bottom)/height);
  const densityX=columns/w,densityY=rows/h;
  return {columns,rows,cssScale,densityX,densityY,
    x:(w-width*cssScale)/2,
    y:top+(h-top-bottom-height*cssScale)/2,
    horizon:h*.33};
}
export function fitArcadeCanvas(canvas,width,height,ctx) {
  const w=canvas.clientWidth, h=canvas.clientHeight || w*height/width;
  const court=canvas.parentElement;
  const props=court&&getComputedStyle(court);
  const safeTop=parseFloat(props?.paddingTop)||0;
  const safeBottom=parseFloat(props?.paddingBottom)||0;
  const v=arcadeViewport(w,h,width,height,window.devicePixelRatio||1,safeTop,safeBottom);
  if(canvas.width!==v.columns||canvas.height!==v.rows){canvas.width=v.columns;canvas.height=v.rows;}
  ctx.setTransform(1,0,0,1,0,0);
  ctx.clearRect(0,0,v.columns,v.rows);
  ctx.setTransform(v.cssScale*v.densityX,0,0,v.cssScale*v.densityY,v.x*v.densityX,v.y*v.densityY);
  return {left:-v.x/v.cssScale,top:(v.horizon-v.y)/v.cssScale,
    width:v.columns/v.densityX/v.cssScale,height:v.rows/v.densityY/v.cssScale};
}
