// Stage-only, default uniform and walk cels refined; shot motion from Development v12.
import {asset} from './version.js?v=stage-motion-20-1';
import {composeOutfit} from './compose.js?v=stage-motion-20-1';
export const stageSnake=Object.freeze({id:'snake',name:'세라',portrait:'snake-card.webp'});
const motion={heightM:1.64, peak:22, stride:.94,
    hold:[[0,0],[46,1],[95,2],[146,8],[224,3]],
    flight:[[0,3],[61,4],[105,9],[151,10],[230,5],[273,6],[322,11],[374,7],[525,1],[615,0]],
    walk:[[0,12],[59.5,16],[119,13],[178.5,17],[238,14],[297.5,18],[357,15],[416.5,19]],
    fumble:[[0,3],[85,8],[171,2],[472,1],[680,0]]};
const base=new URL('./forms/snake/',import.meta.url);
export async function loadStageSnake(){
  const response=await fetch(asset('court-v20-rig.json',base));
  if(!response.ok)throw Error('Snake pose map unavailable');
  const {hands,heightM}=await response.json();
  if(heightM!==motion.heightM||hands?.length!==20||hands.some(p=>p.length!==2||p.some(n=>!Number.isFinite(n)||n<=0||n>=128)))
    throw Error('Snake pose map invalid');
  const rig={pivot:[64,118],standingPixels:96,heightM,cellSize:256,columns:4,drawSize:128,
    releaseMs:230,strideM:motion.stride,jump:{startMs:16,durationMs:366,peakPixels:motion.peak},
    hands,loopMs:{ready:860,walk:476},catchMs:155,arcadeActorScale:1,
    poses:{ready:[[0,0],[474,1]],hold:motion.hold,flight:motion.flight,walk:motion.walk,fumble:motion.fumble}};
  const form={id:stageSnake.id,base,rig,defaultHead:'fixed',skin:{court:{sheet:'court-v20-poses.webp',grip:'court-v20-grip.png'}}};
  const art=await composeOutfit(form,{courtKit:true,head:'fixed',top:'none',bottom:'none',colors:{skin:'gray'}});
  if([art.sheet,art.grip].some(im=>im?.width!==1024||im.height!==1280))throw Error('Snake dimensions');
  return {...rig,id:stageSnake.id,name:stageSnake.name,atlasImage:art.sheet,gripImage:art.grip};
}
