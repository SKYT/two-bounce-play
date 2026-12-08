export const court = {
  floor: '#216563', line: '#c4d6c6', lineWidth: 1.8,
  widthM: 15, lengthM: 14, laneWidthM: 4.9, freeThrowDepthM: 5.8,
  circleRadiusM: 1.8, arcRadiusM: 6.75, cornerOffsetM: 6.6
};

// Geometry is in world metres and is unchanged by camera motion.
export function courtGeometry(court, rimDepth) {
  function arc(depth, radius, start, end) {
    return Array.from({length:65}, (_,i) => {
      const t = start + (end - start) * i / 64;
      return [radius * Math.cos(t), depth + radius * Math.sin(t)];
    });
  }
  const half = court.widthM / 2, lane = court.laneWidthM / 2;
  const end = court.lengthM, free = court.freeThrowDepthM, corner = court.cornerOffsetM;
  const a = Math.acos(corner / court.arcRadiusM);
  return [
    {points:[[-half,0],[half,0],[half,end],[-half,end]],close:true},
    {points:[[-lane,0],[-lane,free],[lane,free],[lane,0]],close:false},
    {points:arc(free,court.circleRadiusM,0,Math.PI),close:false},
    {points:arc(end,court.circleRadiusM,Math.PI,2*Math.PI),close:false},
    {points:[[corner,0],...arc(rimDepth,court.arcRadiusM,a,Math.PI-a),[-corner,0]],close:false}
  ];
}
function trace(path,points,close) {
  points.forEach((p,i)=>{if(i)path.lineTo(p.x,p.y);else path.moveTo(p.x,p.y);});
  if(close)path.closePath();
}

// Renderer-local, one projected court retained. Same five strokes and logical
// coordinates as the original; no raster scaling or changes to line widths.
export function createCourtPainter(court, rimDepth) {
  const geometry=courtGeometry(court,rimDepth);
  let previous=null, paths=[];
  return (ctx, project) => {
    if(previous!==project) {
      paths=geometry.map(({points,close})=>{
        const projected=points.map(([x,y])=>project(x,y));
        const path=typeof Path2D==='function'?new Path2D():null;
        if(path)trace(path,projected,close);
        return {projected,close,path};
      });
      previous=project;
    }
    ctx.strokeStyle=court.line;
    ctx.lineWidth=court.lineWidth;
    const key='key' in court && typeof court.key==='string'?court.key:null;
    for(const [i,{projected,close,path}] of paths.entries()) {
      if(!path) {ctx.beginPath();trace(ctx,projected,close);}
      if(key&&i===1){ctx.fillStyle=key;if(path)ctx.fill(path);else ctx.fill();}
      if(path)ctx.stroke(path);else ctx.stroke();
    }
  };
}
export function drawCourt(ctx,project,court,rimDepth) {
  createCourtPainter(court,rimDepth)(ctx,project);
}
