// Stage preview roster only. These are not unlocks or release candidates.
import {asset} from './version.js?v=zodiac-guide-v1';
import {composeOutfit} from './compose.js?v=zodiac-guide-v1';
import {stageZodiacRoster} from './stage-zodiac-manifest.js?v=roster-names-v1';
export {stageZodiacRoster};

const profiles={
 'riki':[.80,464,22,366], 'bowen':[1.20,560,23,400],
 'tyra':[1.04,510,25,390], 'tori':[.82,464,23,365],
 'dre-v':[1.24,560,30,431], 'sera-v':[.94,476,22,366],
 'rein':[1.22,535,26,390], 'rami':[.89,505,22,375],
 'moni':[.95,494,24,382], 'roa':[.94,508,24,380],
 'cody':[.95,501,23,375], 'pio':[1.11,550,23,398],
};
const lookup=new Map(stageZodiacRoster.map(player=>[player.id,player]));
export const zodiacArtBase=id=>new URL('./forms/zodiac/'+id+'/',import.meta.url);
export const stageZodiacPortrait=id=>asset(id==='moni'?'portrait-sd-v2.webp':'portrait-sd-v3.webp',zodiacArtBase(id)).href;
export const stageZodiacFragment=id=>asset('fragment-mini.webp',zodiacArtBase(id)).href;

// Nonwalk frames 0..11 follow the production guide. Release contact is 230ms
// in rig time; the existing rhythm-gauge conversion still owns the input timing.
function motion(id,lapse,duration){
 const quiet=id==='sera-v'||id==='rami'||id==='pio';
 const high=id==='dre-v'||id==='rein'||id==='roa'||id==='bowen';
 const land=16+duration;
 const lastPre=Math.round(land-35);
 const landing=Math.round(land+1);
 // The v cels keep both hands around the ball at apex rather than depicting follow-through.
 const heldApex=id==='dre-v'||id==='sera-v';
 return {
  ready:[[0,0],[quiet?500:460,1]],
  hold:[[0,0],[quiet?54:38,1],[quiet?112:81,2],[high?148:166,8],[220,3]],
  flight:[[0,3],[quiet?58:53,8],[103,4],[153,9],...(heldApex?[[193,10]]:[]),[230,5],
    ...(heldApex?[]:[[249,10]]),[Math.min(lastPre-22,high?306:284),6],[lastPre,11],[landing,7],[landing+110,1],[landing+210,0]],
  walk:Array.from({length:8},(_,i)=>[lapse*i/8,12+i]),
  fumble:[[0,3],[94,8],[187,2],[460,1],[660,0]],
 };
}

export async function loadStageZodiacRig(id){
 const item=lookup.get(id);
 if(!item) throw Error('Unknown Stage player');
 const base=zodiacArtBase(id), res=await fetch(asset('court-rig.json',base));
 if(!res.ok) throw Error('Stage player pose map unavailable: '+id);
 const {heightM,hands}=await res.json();
 if(!Number.isFinite(heightM)||heightM<1.3||heightM>2.3||
    !Array.isArray(hands)||hands.length!==20||
    hands.some(p=>!Array.isArray(p)||p.length!==2||p.some(n=>!Number.isFinite(n)||n<=0||n>=128)))
   throw Error('Stage player pose map invalid: '+id);
 const [strideM,lapse,peakPixels,durationMs]=profiles[id];
 const rig={pivot:[64,118],standingPixels:96,heightM,cellSize:256,columns:4,drawSize:128,
   releaseMs:230,strideM,jump:{startMs:16,durationMs,peakPixels},hands,
   loopMs:{ready:860,walk:lapse},catchMs:155,arcadeActorScale:1,poses:motion(id,lapse,durationMs)};
 return {...rig,id,name:item.name};
}

export async function loadStageZodiac(id){
 const rig=await loadStageZodiacRig(id),base=zodiacArtBase(id);
 const form={id,base,rig,defaultHead:'fixed',
   skin:{court:{sheet:'court-poses.webp',grip:'court-grip.png'}}};
 const art=await composeOutfit(form,{courtKit:true,head:'fixed',top:'none',bottom:'none',colors:{skin:'gray'}});
 if([art.sheet,art.grip].some(im=>im?.width!==1024||im.height!==1280))
   throw Error('Stage player dimensions: '+id);
 return {...rig,atlasImage:art.sheet,gripImage:art.grip};
}
