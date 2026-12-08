import {isArcadeItemMilestone} from './run-items.js';
import {asset} from './version.js';
import {ball} from './art/ball.js';
import {ARCADE_ACTOR_SCALE} from './frame.js';
import {ownsUnlock,grantCoins,balance,buyUnlock} from './wallet.js';

export const PIECES_TO_RECRUIT=3;
export const PLAYER_RECRUIT_COST=100;
export const canBuyCompletedRecruit=wallet=>!!wallet&&balance(wallet)>=PLAYER_RECRUIT_COST;
export const SIGNUP_COINS=100;
export const grantSignupCoins=(wallet,identified)=>identified&&wallet?grantCoins(wallet,'signup:first-welcome',SIGNUP_COINS):wallet;
export const arcadePlayers=Object.freeze([
  Object.freeze({id:'saemi', name:'쌔미', portrait:'saemi-card.png', sticker:'saemi-card.png'}),
  Object.freeze({id:'lara', name:'라라', portrait:'lara-cheer-card-v3.png', sticker:'lara-recruit-icon.svg'})
]);
export const arcadePortrait=file=>asset('./arcade-players/'+file,import.meta.url).href;
export const arcadeOwns=(wallet,id)=>id==='saemi'||(!!wallet&&(wallet.arcadeRecruits?.includes(id)||ownsUnlock(wallet,'player:'+id)));
export const arcadeChoice=(wallet,id)=>arcadeOwns(wallet,id)?id:'saemi';
export const newRecruitRun=()=>({target:null,pieces:0,nextPieceAt:null});
export function offerPlayerPiece(wallet,run,goals,firstRoll,pick,waitRoll){
  if(!wallet||!run||run.pieces>=PIECES_TO_RECRUIT||!isArcadeItemMilestone(goals))return null;
  if(run.target){
    if(run.nextPieceAt==null||goals<run.nextPieceAt)return null;
  }else if(!(firstRoll>=0&&firstRoll<.3))return null;
  const pool=arcadePlayers.filter(p=>p.id!=='saemi'&&!arcadeOwns(wallet,p.id)&&(!run.target||p.id===run.target));
  if(!pool.length)return null;
  const card=pool[Math.max(0,Math.min(pool.length-1,Math.floor((pick||0)*pool.length)))];
  run.target=card.id;
  // In this match the character is fixed. Only the hidden ETA varies from here.
  // If the card is skipped, the same missing piece will be offered again.
  run.nextPieceAt=goals+(waitRoll<.5?10:20);
  return card;
}
export function buyCompletedRecruit(wallet,run,id){
  if(!canBuyCompletedRecruit(wallet)||!run||run.target!==id||run.pieces!==PIECES_TO_RECRUIT||arcadeOwns(wallet,id)||!arcadePlayers.some(p=>p.id===id))return wallet;
  return buyUnlock(wallet,'player:'+id,PLAYER_RECRUIT_COST);
}

async function image(file){
  const i=new Image();
  i.src=arcadePortrait(file);
  await i.decode();
  return i;
}
export async function loadArcadeRosterPlayer(id,savedTone){
  if(id==='saemi'&&['gray','tan','deep'].includes(savedTone)){
    // Existing developer selections are honored; the untouched default is the approved maroon art.
    const {loadArcadePlayer}=await import('./players.js');
    return loadArcadePlayer(savedTone);
  }
  const lara=id==='lara';
  const [spec,atlasImage,gripImage]=await Promise.all([
    fetch(arcadePortrait(lara?'lara-cheer-meta.json':'saemi.json')).then(r=>{if(!r.ok)throw Error('Player metadata');return r.json()}),
    image(lara?'lara-cheer-face-lock-v7.webp':'saemi-atlas.webp'),
    lara?null:image('saemi-grip.webp')
  ]);
  const size=4*spec.cellSize;
  if(spec.id!==id||atlasImage.naturalWidth!==size||atlasImage.naturalHeight!==size||
      (!lara&&(gripImage.naturalWidth!==size||gripImage.naturalHeight!==size)))throw Error('Player art dimensions');
  return {...spec,atlasImage,gripImage,releaseMs:230};
}

export const arcadeMannequin=Object.freeze({
  id:'gray-mannequin',name:'회색 마네킹',
  icon:'data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 64"><rect width="48" height="64" rx="6" fill="#263852"/><g stroke="#a7a7a7" stroke-linecap="round" stroke-linejoin="round" fill="none"><path d="M24 22v17m0-14-10 7 5 6m5-13 10 7-5 6m-5 0-7 12v7m7-19 7 12v7" stroke-width="5"/><circle cx="24" cy="15" r="5" stroke="#bdbdbd" stroke-width="4"/></g></svg>')
});
let mannequinArt;
export function loadArcadeMannequin(){
  if(!mannequinArt)mannequinArt=buildArcadeMannequin().catch(error=>{mannequinArt=null;throw error;});
  return mannequinArt;
}
async function buildArcadeMannequin(){
  const {drawMannequin,drawMannequinGrip,grayMannequinRig}=await import('./mannequin.js');
  const json=async file=>{
    const r=await fetch(arcadePortrait(file));
    if(!r.ok)throw Error('Mannequin geometry unavailable');
    return r.json();
  };
  const [spec,rig]=await Promise.all([json('saemi.json'),json('../forms/female-normal/shot-rig.json')]);
  if(rig.frames.length!==16||spec.drawSize!==128)throw Error('Invalid mannequin rig');
  const cellSize=128;
  const sheet=()=>{const c=document.createElement('canvas');c.width=c.height=4*cellSize;return c;};
  const atlasImage=sheet(),gripImage=sheet();
  const paint=atlasImage.getContext('2d'),grip=gripImage.getContext('2d');
  const radius=ball.diameterM*spec.standingPixels/(2*spec.heightM*ARCADE_ACTOR_SCALE);
  const grayRig=grayMannequinRig(rig,spec.hands,radius);
  for(let i=0;i<grayRig.frames.length;i++){
    for(const ctx of [paint,grip]){ctx.save();ctx.translate(i%4*cellSize,Math.floor(i/4)*cellSize);}
    drawMannequin(paint,grayRig,i,true);
    drawMannequinGrip(grip,grayRig.frames[i],spec.hands[i],radius);
    paint.restore();grip.restore();
  }
  // Use the same 16-frame joints, anchors, jump dimensions and timings. No sexed
  // sprite, garment, face, shoe, or hairstyle assets are loaded for this actor.
  return {...spec,id:arcadeMannequin.id,name:arcadeMannequin.name,shotRig:null,cellSize,atlasImage,gripImage};
}
