// Stage only: two finished atlases, one gameplay identity and motion rig.
import {asset} from './version.js?v=stage-motion-20-1';
import {composeOutfit} from './compose.js?v=stage-motion-20-1';

const motion={heightM:1.90, peak:30, stride:1.24,
    hold:[[0,0],[38,1],[71,2],[124,8],[174,9],[223,3]],
    flight:[[0,3],[64,4],[126,10],[187,11],[230,5],[308,6],[385,11],[438,7],[560,1],[655,0]],
    walk:[[0,12],[63,16],[126,13],[203,17],[280,14],[343,18],[406,15],[483,19]],
    fumble:[[0,3],[100,8],[205,2],[495,1],[720,0]]};

export const stageDragon=Object.freeze({
  id:'dragon',name:'드레이',portrait:'dragon/base-preview.webp',
  costumes:Object.freeze([
    Object.freeze({id:'base',name:'기본 코스튬',prefix:'court',image:'base-preview.webp'}),
    Object.freeze({id:'uniform-05',name:'농구 유니폼 05',prefix:'uniform-05',image:'uniform-05-preview.webp'}),
  ]),
});
const base=new URL('./forms/dragon/',import.meta.url);
export const dragonCostume=id=>stageDragon.costumes.find(c=>c.id===id)??stageDragon.costumes[0];
export const dragonPreview=costume=>asset(costume.image,base).href;

export async function loadStageDragon(costumeId){
  const costume=dragonCostume(costumeId);
  const response=await fetch(asset(costume.prefix+'-v20-rig.json',base));
  if(!response.ok)throw Error('Dragon costume pose map unavailable');
  const {hands,heightM}=await response.json();
  if(heightM!==motion.heightM||hands?.length!==20||hands.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n)||n<=0||n>=128)))
    throw Error('Dragon costume pose map invalid');
  const rig={pivot:[64,118],standingPixels:96,heightM,cellSize:256,columns:4,drawSize:128,
    releaseMs:230,strideM:motion.stride,jump:{startMs:16,durationMs:431,peakPixels:motion.peak},
    hands,loopMs:{ready:860,walk:560},catchMs:155,arcadeActorScale:1,
    poses:{ready:[[0,0],[474,1]],hold:motion.hold,flight:motion.flight,walk:motion.walk,fumble:motion.fumble}};
  const form={id:stageDragon.id,base,rig,defaultHead:'fixed',skin:{court:{sheet:costume.prefix+'-v20-poses.webp',grip:costume.prefix+'-v20-grip.png'}}};
  const art=await composeOutfit(form,{courtKit:true,head:'fixed',top:'none',bottom:'none',colors:{skin:'gray'}});
  if([art.sheet,art.grip].some(im=>im?.width!==1024||im.height!==1280))throw Error('Dragon costume dimensions');
  return {...rig,id:stageDragon.id,costumeId:costume.id,name:stageDragon.name,atlasImage:art.sheet,gripImage:art.grip};
}
