// 018-H5: offline authoring layers; not a new runtime renderer.
// Inputs are exact court atlas and H4 proof. Every visible source pixel is
// assigned to one layer. The inferred crown is a DRAFT mask, not approved art.
const SIZE=1024,CELL=256;
const offset=(n,x,y)=>(((n>>2)*CELL+y)*SIZE+(n%4)*CELL+x)*4;
const fresh=()=>({width:SIZE,height:SIZE,data:new Uint8ClampedArray(SIZE*SIZE*4)});
const check=i=>{if(i?.width!==SIZE||i?.height!==SIZE||i.data.length!==SIZE*SIZE*4)throw Error('expected 1024px atlas')};
const same=(a,b,i)=>a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3];
const nearBody=(m,n,x,y)=>[[-1,0],[1,0],[0,-1],[0,1]].some(([dx,dy])=>x+dx>=0&&x+dx<CELL&&y+dy>=0&&y+dy<CELL&&m.data[offset(n,x+dx,y+dy)]===255);
const seam=(b,e,y)=>b[0]-(y<e[1]-4?4:y<=b[3]?2:-3);
const hairInk=p=>p[3]>0&&((p[0]-p[2]>=8&&p[0]-p[1]>=3)||(Math.max(p[0],p[1],p[2])<105&&p[0]>=p[2]-5&&p[0]>=p[1]-5));
const neutral=p=>p[3]===255&&Math.max(p[0],p[1],p[2])-Math.min(p[0],p[1],p[2])<=32;
export const LAYERS=['back','body','shoulder','front'];
export function separateCourtLayers(court,material,grip,catalog,proof=null){
  [court,material,grip].forEach(check);
  const target=proof?.image??court;check(target);
  if(catalog?.routes?.court?.length!==16)throw Error('missing court registration');
  const layers=Object.fromEntries(LAYERS.map(k=>[k,fresh()]));
  const missing=fresh(),editable=fresh(),restored=new Set(proof?.image?.restoredPixels??[]);
  const stats=[];
  for(let n=0;n<16;n++){
    const {bounds:b,anchors:{eyes:e},parts}=catalog.routes.court[n];
    // Even an original eye wrongly classified as hair is not a crown candidate.
    const facePixels=new Set();
    for(const variants of Object.values(parts??{}))for(const patch of Object.values(variants))for(const p of patch)facePixels.add(offset(n,p[0],p[1]));
    const count={pose:n,back:0,body:0,shoulder:0,front:0,missing:0};
    for(let y=0;y<CELL;y++)for(let x=0;x<CELL;x++){
      const i=offset(n,x,y),src=court.data.subarray(i,i+4),p=target.data.subarray(i,i+4);
      const m=material.data[i],protectedPixel=m!==0||grip.data[i]>0||facePixels.has(i);
      const rear=x<seam(b,e,y)&&y>=b[1]-18&&y<b[3]+39&&x>=b[0]-68;
      const oldRear=rear&&!protectedPixel&&hairInk(src)&&!(neutral(src)&&nearBody(material,n,x,y));
      const changed=!same(court.data,target.data,i);
      if(protectedPixel&&changed)throw Error('protected source altered '+n+':'+x+','+y);
      // Authoring mask only: source hair or previously repaired area. No edits
      // outside original silhouette, face, crown, material or held-ball fingers.
      if(rear&&!protectedPixel&&src[3]===255&&y>=b[3]-5&&y<=b[3]+24&&(oldRear||restored.has(i))){
        editable.data.set([255,255,255,255],i);
      }
      if(proof?.review?.data[i]===255&&proof.review.data[i+1]===166&&proof.review.data[i+3]&&!p[3]){
        missing.data.set([255,166,64,255],i);count.missing++;
      }
      if(!p[3])continue;
      let layer='body';
      if(restored.has(i))layer='shoulder';
      else if(rear&&!protectedPixel&&(changed||oldRear)&&hairInk(p))layer='back';
      else if(!protectedPixel&&y>=b[1]-18&&y<e[1]-4&&x>=seam(b,e,y)&&x<=b[2]+8&&hairInk(p))layer='front';
      layers[layer].data.set(p,i);count[layer]++;
    }
    stats.push(count);
  }
  // Flatten is exact for visible pixels; hidden RGB under alpha 0 is not art.
  const result={layers,missing,editable,stats,target};
  assertLayerRoundTrip(result);
  return result;
}
export function flattenLayers(layers){
  const out=fresh();
  for(const name of LAYERS){const layer=layers[name];check(layer);
    for(let i=0;i<out.data.length;i+=4){if(!layer.data[i+3])continue;if(out.data[i+3])throw Error('overlap '+name);out.data.set(layer.data.subarray(i,i+4),i);}
  }
  return out;
}
export function assertLayerRoundTrip(result){
  const flat=flattenLayers(result.layers),original=result.target;
  for(let i=0;i<flat.data.length;i+=4){
    if(flat.data[i+3]!==original.data[i+3]||(flat.data[i+3]&&!same(flat.data,original.data,i)))throw Error('layer roundtrip '+i);
  }
  return true;
}
// Explicit draft shoulder pixels. Allow only editable *unoccupied* pixels;
// use an existing registered grayscale body donor from same pose within 20px.
// No fabricated palette, no overwrite of the visible hair, no cross-pose smear.
export function applyShoulderDraft(result,court,material,edits){
  [court,material].forEach(check);const shoulder={...result.layers.shoulder,data:result.layers.shoulder.data.slice()},seen=new Set();
  for(const edit of edits){
    const {pose,x,y,sx,sy}=edit;
    if(![pose,x,y,sx,sy].every(Number.isInteger)||pose<0||pose>=16||[x,y,sx,sy].some(v=>v<0||v>=CELL))throw Error('invalid edit coordinate');
    if(Math.hypot(x-sx,y-sy)>20)throw Error('donor too far');
    const i=offset(pose,x,y),j=offset(pose,sx,sy),donor=court.data.subarray(j,j+4);
    if(seen.has(i)||!result.editable.data[i+3]||result.target.data[i+3]||material.data[j]!==255||!neutral(donor))throw Error('protected or unsupported shoulder edit');
    seen.add(i);shoulder.data.set(donor,i);
  }
  return {...result.layers,shoulder};
}
