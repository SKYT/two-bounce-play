// ART 018: experimental court back-hair transfer. Keep the original face and body.
// Both inputs are registered 1024x1024 atlases (4 x 4, 256px cells).
// The original court face, crown, body and hands remain read-only.
// A hidden shoulder cannot be inferred from the flattened court master. Mark the
// exposed boundary for review instead of painting invented body pixels.
const SIZE=1024, CELL=256;
const pixel=(n,x,y)=>(((Math.floor(n/4)*CELL+y)*SIZE)+(n%4)*CELL+x)*4;
const inside=(x,y)=>x>=0&&x<CELL&&y>=0&&y<CELL;
const rgba=(im,n,x,y)=>inside(x,y)?im.data.subarray(pixel(n,x,y),pixel(n,x,y)+4):new Uint8ClampedArray(4);
const warm=p=>p[3]>0&&p[0]-p[2]>=8&&p[0]-p[1]>=3;
const dark=p=>p[3]>0&&Math.max(p[0],p[1],p[2])<105&&p[0]>=p[2]-5&&p[0]>=p[1]-5;
const skinInk=p=>p[0]>=150&&p[1]>=85&&p[0]-p[1]>=20&&p[1]-p[2]>=8;
const nearBody=(mask,n,x,y)=>[[-1,0],[1,0],[0,-1],[0,1]].some(([a,b])=>rgba(mask,n,x+a,y+b)[0]===255);
const seam=(b,e,y)=>b[0]-(y<e[1]-4?4:y<=b[3]?2:-3);
function check(im){if(im?.width!==SIZE||im?.height!==SIZE||im.data.length!==SIZE*SIZE*4)throw Error('hair study requires 1024x1024 RGBA');}
export function studyCourtHair(court,mask,legacy,catalog,grip=null,withReview=true){
  [court,mask,legacy].forEach(check); if(grip)check(grip);
  if(catalog.routes?.court?.length!==16||catalog.routes?.head?.length!==16)throw Error('missing face registration');
  const data=new Uint8ClampedArray(court.data),review=withReview?new Uint8ClampedArray(SIZE*SIZE*4):null,frames=[];
  for(let n=0;n<16;n++){
    const c=catalog.routes.court[n].bounds,h=catalog.routes.head[n].bounds,ce=catalog.routes.court[n].anchors.eyes,he=catalog.routes.head[n].anchors.eyes;
    const dx=Math.round((c[0]-h[0]+ce[0]-he[0])/2),dy=ce[1]-he[1];
    let removed=0,added=0,blocked=0,uncertain=0;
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
      if(old&&!next){data.fill(0,i,i+4);removed++;if(nearBody(mask,n,x,y)){review?.set([255,166,64,255],i);uncertain++;}}
      if(next){
        if(old||p[3]===0){data.set(q,i);added++;}
        else blocked++;
      }
    }
    frames.push({pose:n,dx,dy,removed,added,blocked,uncertain});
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
  return {image:{width:SIZE,height:SIZE,data},review:review?{width:SIZE,height:SIZE,data:review}:null,frames};
}

// Runtime: calculate once per decoded original/alternate atlas. Weak keys let
// the preview discard its temporary data; all variants use the same protected
// original skin and grip masks, and face patches are still applied separately.
const transfers=new WeakMap();
export function courtHairImage(court,mask,legacy,catalog,grip){
  let byHair=transfers.get(court);if(!byHair){byHair=new WeakMap();transfers.set(court,byHair);}
  if(!byHair.has(legacy))byHair.set(legacy,studyCourtHair(court,mask,legacy,catalog,grip,false).image);
  return byHair.get(legacy);
}
export function courtHeadAllowed(form,id){
  return id===form.defaultHead || (!!form.faceData && !!form.heads?.[id] && (form.skin?.court?.experimentalHeads??[]).includes(id));
}
