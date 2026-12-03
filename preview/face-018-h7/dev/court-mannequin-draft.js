// H7 authoring-only hidden surfaces. A single draft per body form, independent of hair ID.
// Legacy part-map registration constrains a NEW underpaint; it is not an exact hidden original.
const S=256,W=1024,inside=(x,y)=>x>=0&&x<S&&y>=0&&y<S;
const at=(n,x,y)=>(((n>>2)*S+y)*W+n%4*S+x)*4;
const get=(im,n,x,y)=>{if(!inside(x,y))return [0,0,0,0];const k=im.width/W,c=im.width/4,i=((n>>2)*c+Math.floor(y*k))*im.width+n%4*c+Math.floor(x*k);return Array.from(im.data.subarray(i*4,i*4+4));};
const gray=p=>p[3]===255&&Math.max(...p.slice(0,3))-Math.min(...p.slice(0,3))<=32;
const lum=p=>.299*p[0]+.587*p[1]+.114*p[2];
const skin=p=>p[3]===255&&p[0]>=135&&p[0]>p[1]+12&&p[1]>p[2]+5;
const labels=[[255,128,0],[0,255,255],[0,0,255]];
const legacySkin=(body,map,n,x,y)=>{const p=get(map,n,x,y),q=get(body,n,x,y);return p[3]>=128&&q[3]===255&&labels.some(c=>c.reduce((s,v,i)=>s+(v-p[i])**2,0)<=28**2)?q:null};
export function buildMannequinDraft(court,material,grip,legacy,map,catalog,split,fits){
 if(fits.length!==16)throw Error('missing pose registration');
 const frames=[];
 for(let n=0;n<16;n++){
  const b=catalog.routes.court[n].bounds,e=catalog.routes.court[n].anchors.eyes,{dx,dy,score}=fits[n];
  const shoulder=[],scalp=[],donors=[],face=[];
  for(let y=Math.max(0,b[1]-12);y<=Math.min(255,b[3]+34);y++)for(let x=Math.max(0,b[0]-34);x<=Math.min(255,b[2]+12);x++){
   const i=at(n,x,y),p=get(court,n,x,y),m=material.data[i];
   if(m===255&&gray(p)&&!grip.data[i])donors.push({x,y,p,q:legacySkin(legacy,map,n,x-dx,y-dy)});
   if(m===128&&skin(p)&&!grip.data[i])face.push({x,y,p});
  }
  // Reconstruct the concealed back shoulder from the registered legacy material map.
  // Limit to a rear-hair pixel, within a connected visible shoulder neighbourhood.
  // Shade with an actual grey court palette sample, not a copied legacy skin colour.
  if(score>=.66)for(let y=b[3]-5;y<=Math.min(255,b[3]+29);y++)for(let x=Math.max(0,b[0]-32);x<b[0]+2;x++){
   const i=at(n,x,y);
   if(!split.layers.back.data[i+3]||material.data[i]||grip.data[i])continue;
   const q=legacySkin(legacy,map,n,x-dx,y-dy);if(!q)continue;
   const support=[[0,0],[1,0],[-1,0],[0,1],[0,-1]].filter(([a,z])=>legacySkin(legacy,map,n,x-dx+a,y-dy+z)).length;
   if(support<3)continue;
   const near=donors.map(d=>({...d,d:Math.hypot(d.x-x,d.y-y)})).filter(d=>d.d<=12&&d.q&&Math.abs(d.y-y)<=5);
   if(!near.length)continue;
   near.sort((a,b)=>a.d*6+Math.abs(lum(a.q)-lum(q))-(b.d*6+Math.abs(lum(b.q)-lum(q))));
   const d=near[0];shoulder.push([x,y,...d.p.slice(0,3),255]);
  }
  // Scalp underpainting: a fitted cap below the original hair silhouette.
  // Only paint hair-owned pixels, never the existing face/eyes or crown mask.
  const w=b[2]-b[0]+1,h=b[3]-b[1]+1,cx=b[0]+w*.44,cy=b[1]+h*.29,rx=w*.73,ry=h*.72;
  if(face.length>=8)for(let y=Math.max(0,Math.floor(cy-ry));y<=Math.min(e[1]+2,Math.ceil(cy+ry));y++)for(let x=Math.max(0,Math.floor(cx-rx));x<=Math.min(255,Math.ceil(cx+rx));x++){
   const i=at(n,x,y),u=(x-cx)/rx,v=(y-cy)/ry;
   if(u*u+v*v>1||material.data[i]||grip.data[i]||!(split.layers.front.data[i+3]||split.layers.back.data[i+3]))continue;
   const near=face.map(d=>({...d,d:Math.hypot(d.x-x,d.y-y)})).filter(d=>d.d<=22);
   if(!near.length)continue;
   // Darker near the rear perimeter; choose an existing face ink.
   near.sort((a,b)=>a.d-b.d);const pool=near.slice(0,Math.min(8,near.length)).sort((a,b)=>lum(a.p)-lum(b.p));
   const idx=Math.round(Math.max(0,Math.min(1,.64-.42*Math.max(0,Math.abs(u)-.35)-.25*Math.max(0,-v)))*(pool.length-1));
   scalp.push([x,y,...pool[idx].p.slice(0,3),255]);
  }
  frames.push({pose:n,fit:score,shoulder,scalp});
 }
 return {v:1,form:catalog.form,state:'unapproved-underpaint',frames};
}

// Compose authoring previews only. Source masks must match before applying any
// hidden-surface artwork. The original hair can be overlaid without changing
// a single visible pixel; the draft never overwrites protected material.
const blank=()=>({width:W,height:W,data:new Uint8ClampedArray(W*W*4)});
export function renderMannequinDraft(court,material,grip,split,catalog,draft,alternate=null){
 if(draft.v!==1||draft.form!==catalog.form||draft.state!=='unapproved-underpaint'||draft.frames.length!==16)throw Error('invalid mannequin draft');
 const core={...split.layers.body,data:split.layers.body.data.slice()},shoulder=blank(),scalp=blank(),restoredMask=blank(),seen=new Set();
 for(let n=0;n<16;n++){
  const f=draft.frames[n];if(f.pose!==n)throw Error('pose order mismatch');
  for(const type of ['shoulder','scalp'])for(const p of f[type]){
   const [x,y,r,g,b,a]=p;
   if(!Number.isInteger(x)||!Number.isInteger(y)||!inside(x,y)||a!==255||[r,g,b].some(v=>!Number.isInteger(v)||v<0||v>255))throw Error('invalid draft pixel');
   const i=at(n,x,y),allowed=type==='shoulder'?split.layers.back.data[i+3]:split.layers.back.data[i+3]||split.layers.front.data[i+3];
   if(!allowed||!court.data[i+3]||material.data[i]||grip.data[i]||core.data[i+3]||seen.has(i))throw Error('protected draft pixel');
   seen.add(i);const layer=type==='shoulder'?shoulder:scalp;layer.data.set(p.slice(2),i);
   core.data.set(p.slice(2),i);const v=type==='shoulder'?255:128;restoredMask.data.set([v,v,v,255],i);
  }
 }
 const recombined={...core,data:core.data.slice()};
 for(const layer of [split.layers.back,split.layers.front])for(let i=0;i<recombined.data.length;i+=4)if(layer.data[i+3])recombined.data.set(layer.data.subarray(i,i+4),i);
 for(let i=0;i<recombined.data.length;i+=4){
  if(recombined.data[i+3]!==court.data[i+3]||(court.data[i+3]&&[0,1,2].some(k=>recombined.data[i+k]!==court.data[i+k])))throw Error('source round trip failed');
 }
 // Alternate hair preview: only expose the new underpainting in transparent
 // areas; do not replace the selected hair, clothing, face or existing skin.
 const target=alternate??court,preview={...target,data:target.data.slice()},exposed={shoulder:0,scalp:0};
 for(const i of seen)if(!target.data[i+3]){
  preview.data.set(core.data.subarray(i,i+4),i);
  exposed[restoredMask.data[i]===255?'shoulder':'scalp']++;
 }
 return {core,shoulder,scalp,restoredMask,recombined,preview,exposed};
}
