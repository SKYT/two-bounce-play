// ART 018: experimental court back-hair transfer. Keep the original face and body.
// Both inputs are registered 1024x1024 atlases (4 x 4, 256px cells).
// The original court face, crown, body and hands remain read-only.
// Only restore tiny, locally supported body notches. Large hidden shoulder
// regions cannot be reconstructed from the flattened master and remain marked.
const SIZE=1024, CELL=256;
const pixel=(n,x,y)=>(((Math.floor(n/4)*CELL+y)*SIZE)+(n%4)*CELL+x)*4;
const inside=(x,y)=>x>=0&&x<CELL&&y>=0&&y<CELL;
const rgba=(im,n,x,y)=>inside(x,y)?im.data.subarray(pixel(n,x,y),pixel(n,x,y)+4):new Uint8ClampedArray(4);
const warm=p=>p[3]>0&&p[0]-p[2]>=8&&p[0]-p[1]>=3;
const dark=p=>p[3]>0&&Math.max(p[0],p[1],p[2])<105&&p[0]>=p[2]-5&&p[0]>=p[1]-5;
const skinInk=p=>p[0]>=150&&p[1]>=85&&p[0]-p[1]>=20&&p[1]-p[2]>=8;
const nearBody=(mask,n,x,y)=>[[-1,0],[1,0],[0,-1],[0,1]].some(([a,b])=>rgba(mask,n,x+a,y+b)[0]===255);
const seam=(b,e,y)=>b[0]-(y<e[1]-4?4:y<=b[3]?2:-3);
const orthogonal=[[-1,0],[1,0],[0,-1],[0,1]];
const around=[...orthogonal,[-1,-1],[1,-1],[-1,1],[1,1]];
const grayBody=p=>p[3]===255&&Math.max(p[0],p[1],p[2])-Math.min(p[0],p[1],p[2])<=32;
const key=(x,y)=>y*CELL+x;
// Hand-registered root correction for Lara's existing braid, court pose 8.
// The four texels exist in the legacy braid; the head-side seam had clipped them.
// Match original and donor RGBA before applying; do not extrapolate this to other poses.
/** @type {Array<[number,number,number[],number[]]>} */
const LARA_ROOT_8=[
  [123,62,[142,121,114,255],[22,19,18,255]],
  [124,62,[188,169,163,255],[18,17,16,255]],
  [125,62,[204,195,194,255],[18,16,16,255]],
  [126,62,[172,156,150,255],[19,19,17,255]]
];
function registerBraidRoot(court,mask,grip,legacy,catalog,n,b,e,dx,dy,data,review,cleared,added){
  if(catalog.form!=='female-healthy'||n!==8||dx!==5||dy!==0)return 0;
  const same=(a,b)=>a.every((v,i)=>v===b[i]);
  if(!same(rgba(legacy,n,115,62),[24,22,22,255])||
     !same(rgba(court,n,127,62),[57,42,38,255]))return 0;
  if(!LARA_ROOT_8.every(([x,y,original,donor])=>{
    const i=pixel(n,x,y);
    return x<seam(b,e,y)&&rgba(mask,n,x,y)[0]===0&&(!grip||rgba(grip,n,x,y)[0]===0)&&
      cleared.has(key(x,y))&&data[i+3]===0&&same(rgba(court,n,x,y),original)&&same(rgba(legacy,n,x-dx,y-dy),donor);
  }))return 0;
  for(const [x,y,,donor] of LARA_ROOT_8){
    const i=pixel(n,x,y);data.set(donor,i);added.add(key(x,y));cleared.delete(key(x,y));
    review?.set([97,165,255,255],i);
  }
  return LARA_ROOT_8.length;
}
function cleanSeam(court,mask,grip,n,b,e,data,review,cleared,added,restoredPixels){
  const protectedAt=(x,y)=>!inside(x,y)||x>=seam(b,e,y)||rgba(mask,n,x,y)[0]!==0||(grip&&rgba(grip,n,x,y)[0]>0);
  const occupied=(x,y)=>inside(x,y)&&data[pixel(n,x,y)+3]>0;
  // Only restore original opaque hair pixels cleared this pass. Require a
  // concave notch supported by original gray body on at least two axes.
  // One pass; restored pixels can never act as new donors.
  let restored=0,uncertain=0,trimmed=0,detached=0,bridged=0,reconnected=0;
  for(const k of cleared){
    const x=k%CELL,y=k>>8,i=pixel(n,x,y);
    if(protectedAt(x,y)||occupied(x,y))continue;
    const neighbors=around.map(([dx,dy])=>({dx,dy,p:rgba(court,n,x+dx,y+dy),m:rgba(mask,n,x+dx,y+dy)[0]})).filter(a=>a.m===255&&grayBody(a.p));
    const direct=neighbors.filter(a=>Math.abs(a.dx)+Math.abs(a.dy)===1);
    const opposed=(direct.some(a=>a.dx===-1)&&direct.some(a=>a.dx===1))||(direct.some(a=>a.dy===-1)&&direct.some(a=>a.dy===1));
    const twoAxes=direct.some(a=>a.dx!==0)&&direct.some(a=>a.dy!==0);
    // A narrow occluded gap may be bounded by original body ink on both sides.
    // Stop at any non-cleared or protected pixel. No outward contour expansion.
    const ray=(dx,dy)=>{for(let d=1;d<=3;d++){const sx=x+dx*d,sy=y+dy*d;if(!inside(sx,sy))return null;const p=rgba(court,n,sx,sy);if(rgba(mask,n,sx,sy)[0]===255&&grayBody(p))return {p,d};if(!cleared.has(key(sx,sy))||protectedAt(sx,sy)||occupied(sx,sy))return null;}return null;};
    const span=[[1,0],[0,1]].map(([dx,dy])=>[ray(dx,dy),ray(-dx,-dy)]).find(([a,z])=>a&&z&&a.d+z.d<=4);
    const supportedSpan=!!span&&neighbors.length>=2&&direct.length>=1;
    // Keep existing neutral body-edge ink that the warm-hair classifier mistakenly removed.
    // Require local material and RGB agreement, never extend into original transparent space.
    const original=rgba(court,n,x,y);
    const originalEdge=grayBody(original)&&direct.length>=1&&neighbors.length>=3&&direct.some(a=>Math.max(...[0,1,2].map(k=>Math.abs(a.p[k]-original[k])))<=16);
    if(y>=b[3]-5&&y<=b[3]+24&&(direct.length>=3||(direct.length>=2&&neighbors.length>=5&&(opposed||twoAxes))||supportedSpan||originalEdge)){
      // Pick an actual donor pixel (median luminance), not a blended color.
      const pool=[...direct.map(a=>a.p),...(supportedSpan?span.map(a=>a.p):[])].sort((a,b)=>(a[0]+a[1]+a[2])-(b[0]+b[1]+b[2]));
      data.set(originalEdge?original:pool[Math.floor(pool.length/2)],i);restoredPixels.push(i);restored++;
      review?.set([72,208,193,255],i);
    }else if(nearBody(mask,n,x,y)){review?.set([255,166,64,255],i);uncertain++;}
  }
  // Remove detached specks of transferred hair (<= 8 pixels); never erase
  // a large braid/tail simply because the underlying source was disconnected.
  const visited=new Set();
  for(const start of added){
    if(visited.has(start))continue;
    const sx=start%CELL,sy=start>>8;if(!occupied(sx,sy))continue;
    const q=[start];visited.add(start);let anchored=false;
    for(let j=0;j<q.length;j++){
      const k=q[j],x=k%CELL,y=k>>8;
      for(const [dx,dy] of around){
        const a=x+dx,c=y+dy;if(!occupied(a,c))continue;
        const t=key(a,c);
        if(!added.has(t)){anchored=true;continue;}
        if(!visited.has(t)){visited.add(t);q.push(t);}
      }
    }
    if(anchored)continue;
    // Reconnect a significant braid only across a single empty pixel, close
    // to the head root, using ink from the existing component. The far end
    // must be original non-body hair or a transferred piece already touching it.
    if(q.length>8){
      const component=new Set(q), candidates=[];
      for(const k of q){const x=k%CELL,y=k>>8;
        for(const [dx,dy] of around){const a=x+dx,c=y+dy;
          if(protectedAt(a,c)||occupied(a,c)||a<b[0]-20||c<b[1]-5||c>b[3]+7)continue;
          for(const [ux,uy] of around){const tx=a+ux,ty=c+uy,t=key(tx,ty);
            if(!occupied(tx,ty)||component.has(t))continue;
            const p=data.subarray(pixel(n,tx,ty),pixel(n,tx,ty)+4);
            if(!((warm(p)||dark(p))&&!skinInk(p)))continue;
            if(rgba(mask,n,tx,ty)[0]===255)continue;
            if(added.has(t)&&!around.some(([vx,vy])=>occupied(tx+vx,ty+vy)&&!added.has(key(tx+vx,ty+vy))))continue;
            const ink=data.subarray(pixel(n,x,y),pixel(n,x,y)+4);
            candidates.push({a,c,ink:[ink[0],ink[1],ink[2],255],score:Math.abs(c-e[1])+Math.abs(a-b[0]+5)*.3});
          }
        }
      }
      candidates.sort((a,b)=>a.score-b.score);
      if(candidates.length){const p=candidates[0],i=pixel(n,p.a,p.c);data.set(p.ink,i);review?.set([97,165,255,255],i);bridged++;reconnected+=q.length;continue;}
    }
    if(q.length<=8){for(const k of q){const x=k%CELL,y=k>>8,i=pixel(n,x,y);if(protectedAt(x,y))throw Error('speck in protected region');data.fill(0,i,i+4);trimmed++;review?.set([167,139,250,255],i);}}
    else{detached+=q.length;for(const k of q)review?.set([255,166,64,255],pixel(n,k%CELL,k>>8));}
  }
  return {restored,uncertain,trimmed,detached,bridged,reconnected};
}
function check(im){if(im?.width!==SIZE||im?.height!==SIZE||im.data.length!==SIZE*SIZE*4)throw Error('hair study requires 1024x1024 RGBA');}
export function studyCourtHair(court,mask,legacy,catalog,grip=null,withReview=true){
  [court,mask,legacy].forEach(check); if(grip)check(grip);
  if(catalog.routes?.court?.length!==16||catalog.routes?.head?.length!==16)throw Error('missing face registration');
  const data=new Uint8ClampedArray(court.data),review=withReview?new Uint8ClampedArray(SIZE*SIZE*4):null,frames=[],restoredPixels=[];
  for(let n=0;n<16;n++){
    const c=catalog.routes.court[n].bounds,h=catalog.routes.head[n].bounds,ce=catalog.routes.court[n].anchors.eyes,he=catalog.routes.head[n].anchors.eyes;
    const dx=Math.round((c[0]-h[0]+ce[0]-he[0])/2),dy=ce[1]-he[1];
    let removed=0,added=0,blocked=0; const cleared=new Set(),newPixels=new Set();
    for(let y=Math.max(0,c[1]-18);y<Math.min(CELL,c[3]+39);y++)for(let x=Math.max(0,c[0]-68);x<=Math.min(CELL-1,c[0]+4);x++){
      if(x>=seam(c,ce,y))continue;
      const i=pixel(n,x,y),p=rgba(court,n,x,y),m=rgba(mask,n,x,y)[0],q=rgba(legacy,n,x-dx,y-dy);
      // Never touch registered material (skin/arms). Some original warm hair
      // highlights are labelled face; they remain untouched pending manual mask review.
      const protectedPixel=m!==0||(grip&&grip.data[i]>0);
      if(protectedPixel)continue;
      const old=warm(p)||(dark(p)&&!nearBody(mask,n,x,y));
      const sourceHair=(warm(q)||dark(q))&&(catalog.form!=='female-healthy'||!skinInk(q));
      const next=sourceHair&&x-dx<seam(h,he,y-dy);
      if(old&&!next){data.fill(0,i,i+4);removed++;cleared.add(key(x,y));}
      if(next){
        if(old||p[3]===0){data.set(q,i);added++;newPixels.add(key(x,y));}
        else blocked++;
      }
    }
    const registered=registerBraidRoot(court,mask,grip,legacy,catalog,n,c,ce,dx,dy,data,review,cleared,newPixels);
    const cleanup=cleanSeam(court,mask,grip,n,c,ce,data,review,cleared,newPixels,restoredPixels);
    frames.push({pose:n,dx,dy,removed,added,blocked,...cleanup,registered});
  }
  // Independently check that all source skin/arm pixels and the face-side seam
  // are byte-for-byte equal after the transfer. Transparent pixels have no colour.
  for(let n=0;n<16;n++){
    const b=catalog.routes.court[n].bounds,e=catalog.routes.court[n].anchors.eyes;
    for(let y=0;y<CELL;y++)for(let x=0;x<CELL;x++){
      const i=pixel(n,x,y),m=mask.data[i];
      if(m!==0||(grip&&grip.data[i]>0)||x>=seam(b,e,y)){
        if(data[i]!==court.data[i]||data[i+1]!==court.data[i+1]||data[i+2]!==court.data[i+2]||data[i+3]!==court.data[i+3])throw Error('protected pixel changed at pose '+n);
      }
    }
  }
  return {image:{width:SIZE,height:SIZE,data,restoredPixels},review:review?{width:SIZE,height:SIZE,data:review}:null,frames};
}

// Runtime: calculate once per decoded original/alternate atlas. Weak keys let
// the preview discard its temporary data; all variants use the same protected
// original skin and grip masks, and face patches are still applied separately.
const transfers=new WeakMap();
export function courtHairImage(court,mask,legacy,catalog,grip){
  let byHair=transfers.get(court);if(!byHair){byHair=new WeakMap();transfers.set(court,byHair);}
  let entry=byHair.get(legacy);
  if(!entry||entry.mask!==mask||entry.catalog!==catalog||entry.grip!==grip){entry={mask,catalog,grip,image:studyCourtHair(court,mask,legacy,catalog,grip,false).image};byHair.set(legacy,entry);}
  return entry.image;
}
export function courtHeadAllowed(form,id){
  return id===form.defaultHead || (!!form.faceData && !!form.heads?.[id] && (form.skin?.court?.experimentalHeads??[]).includes(id));
}

// Restore material only at newly reconstructed pixels; never tint transferred hair.
const restoredMasks=new WeakMap();
export function courtHairSkinMask(mask,image){
  if(!mask||!image.restoredPixels?.length)return mask;
  if(!restoredMasks.has(image)){
    const data=new Uint8ClampedArray(mask.data);
    for(const i of image.restoredPixels)data.set([255,255,255,255],i);
    restoredMasks.set(image,{...mask,data});
  }
  return restoredMasks.get(image);
}
