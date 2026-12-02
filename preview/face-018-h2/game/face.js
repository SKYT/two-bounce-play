// Face patches are full-colour replacements registered to a specific 1024px source atlas.
// Preserve hair/occlusion when the selected hair has a different pixel at the same coordinate.
export const FACE_SLOTS = ['eyes','brows','nose','mouth'];
export const FACE_LABELS = {eyes:'눈',brows:'눈썹',nose:'코',mouth:'입'};
export const originalFace = () => Object.fromEntries(FACE_SLOTS.map(s => [s,'original']));
export function validFace(face, catalog) {
  if (face === undefined) return true;
  return !!catalog && !!face && typeof face === 'object' && !Array.isArray(face) &&
    Object.keys(face).length === FACE_SLOTS.length &&
    FACE_SLOTS.every(s => catalog.options?.[s]?.includes(face[s]));
}
export function faceKey(face) { return FACE_SLOTS.map(s => face?.[s] ?? 'original').join(','); }
export function faceActive(face) { return FACE_SLOTS.some(s => face?.[s] && face[s] !== 'original'); }
export function faceFor(face, catalog) {
  if (!catalog) return undefined;
  return Object.fromEntries(FACE_SLOTS.map(s => [s, catalog.options[s].includes(face?.[s]) ? face[s] : 'original']));
}
const offset=(n,x,y)=>(((Math.floor(n/4)*256+y)*1024)+(n%4)*256+x)*4;
const same=(a,b,i)=>a[i]===b[i]&&a[i+1]===b[i+1]&&a[i+2]===b[i+2]&&a[i+3]===b[i+3];
function checkSize(image) { if(image?.width!==1024||image?.height!==1024||image.data.length!==1024*1024*4) throw new Error('face atlas must be 1024x1024'); }
export function applyFace(image, catalog, face, route='head', reference=image) {
  if (!faceActive(face)) return image;
  if (!validFace(face,catalog)) throw new Error('unknown face selection');
  checkSize(image); checkSize(reference);
  const frames=catalog.routes?.[route]; if(frames?.length!==16) throw new Error('face route not registered');
  const data=new Uint8ClampedArray(image.data);
  for(let n=0;n<16;n++) {
    const f=frames[n],seen=new Set(); if(f.pose!==n)throw new Error('face pose order');
    for(const s of FACE_SLOTS) for(const [x,y,r,g,b,a] of f.parts[s][face[s]]) {
      if(!Number.isInteger(x)||!Number.isInteger(y)||x<0||x>=256||y<0||y>=256||a!==255||[r,g,b].some(v=>!Number.isInteger(v)||v<0||v>255)) throw new Error('invalid face pixel');
      const i=offset(n,x,y); if(seen.has(i))throw new Error('overlapping face slots'); seen.add(i);
      if(reference.data[i+3]!==255)throw new Error('face reference alpha');
      // Alternate hair may occlude a feature. Never stamp on hair or a transparent area.
      if(!same(image.data,reference.data,i))continue;
      data.set([r,g,b,a],i);
    }
  }
  return {...image,data};
}
// The original court skin mask labels a few eye pixels as 255 (body). Mark only registered
// isolated eye islands and applied feature patches as face material before tinting.
export function faceSkinMask(mask,catalog,face,route,image,reference=image) {
  if(!mask||!catalog||!face)return mask;
  if(mask.width!==1024||mask.height!==1024)return mask;
  const data=new Uint8ClampedArray(mask.data);
  const set=(i,value=128)=>{data[i]=data[i+1]=data[i+2]=value;};
  if(route==='court')for(let n=0;n<16;n++)for(const [x,y] of catalog.recoveredEyePixels?.[n]??[])set(offset(n,x,y),0);
  for(let n=0;n<16;n++)for(const s of FACE_SLOTS)for(const [x,y] of catalog.routes[route][n].parts[s][face[s]]??[]){
    const i=offset(n,x,y);if(same(image.data,reference.data,i))set(i);
  }
  for(let n=0;n<16;n++)for(const s of FACE_SLOTS)for(const [x,y] of catalog.inkProtection?.[route]?.[n]?.[s]?.[face[s]]??[]){
    const i=offset(n,x,y);if(same(image.data,reference.data,i))set(i,0);
  }
  return {...mask,data};
}

// Compact wire catalogue: x,y,r,g,b bytes per opaque pixel, x,y bytes per ink mask pixel.
// The expanded object is loaded once per form. Older/unpacked art studies remain readable.
export function decodeFaceCatalog(catalog) {
  if (!catalog || catalog.packed !== 1) return catalog;
  const unpack=(value,stride)=>{
    if(typeof value!=='string')throw new Error('invalid packed face data');
    const bytes=atob(value);
    if(bytes.length%stride)throw new Error('truncated face data');
    const out=[];
    for(let i=0;i<bytes.length;i+=stride) {
      const p=Array.from({length:stride},(_,j)=>bytes.charCodeAt(i+j));
      out.push(stride===5?[...p,255]:p);
    }
    return out;
  };
  const options=(parts,stride)=>Object.fromEntries(Object.entries(parts).map(([slot,variants])=>[slot,Object.fromEntries(Object.entries(variants).map(([id,value])=>[id,unpack(value,stride)]))]));
  const routes=Object.fromEntries(Object.entries(catalog.routes).map(([route,frames])=>[route,frames.map(f=>({...f,parts:options(f.parts,5)}))]));
  const inkProtection=Object.fromEntries(Object.entries(catalog.inkProtection??{}).map(([route,frames])=>[route,frames.map(f=>options(f,2))]));
  const {packed,...rest}=catalog;
  return {...rest,routes,inkProtection};
}
