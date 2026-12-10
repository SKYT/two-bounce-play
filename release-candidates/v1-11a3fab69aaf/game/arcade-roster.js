import {stageZodiacRoster,stageZodiacPortrait,stageZodiacFragment,loadStageZodiac} from './stage-zodiac.js?v=roster-names-v1';
import {fitStagePresentation} from './lily-presentation.js?v=lily-1';
export {fitStageRelease,fitStageGrip,fitStagePresentation} from './lily-presentation.js?v=lily-1';
import {stageDragon,dragonPreview,loadStageDragon} from './stage-dragon.js?v=stage-motion-20-1';
import {stageSnake,loadStageSnake} from './stage-snake.js?v=stage-motion-20-1';
import {isArcadeItemMilestone} from './run-items.js';
import {asset} from './version.js';
import {ownsUnlock,grantCoins,balance,buyUnlock,validWallet} from './wallet.js';

export const PIECES_TO_RECRUIT=3;
export const PLAYER_RECRUIT_COST=100;
export const canBuyCompletedRecruit=wallet=>!!wallet&&balance(wallet)>=PLAYER_RECRUIT_COST;
export const SIGNUP_COINS=100;
export const grantSignupCoins=(wallet,identified)=>identified&&wallet?grantCoins(wallet,'signup:first-welcome',SIGNUP_COINS):wallet;
export const arcadePlayers=Object.freeze([
  Object.freeze({id:'saemi', name:'쌔미', portrait:'saemi-card.png', sticker:'saemi-card.png'}),
  Object.freeze({id:'lara', name:'라라', portrait:'lara-cheer-card-v3.png', sticker:'lara-recruit-icon.svg'})
]);
// Preserved fitting asset for developer tooling; excluded from the Stage catalogue.
export const stageFittingPlayer=Object.freeze({id:'lara-fitting',name:'릴리',portrait:'lara-fitting-card.png'});
// Stage is a zodiac-only playtest. Historical art remains available to tooling.
export const selectableArcadePlayers=stageZodiacRoster;
const zodiacIDs=new Set(stageZodiacRoster.map(p=>p.id));
export const stageRecruitPlayers=stageZodiacRoster;
const animalNames={riki:'쥐',bowen:'소',tyra:'호랑이',tori:'토끼','dre-v':'용','sera-v':'뱀',rein:'말',rami:'양',moni:'원숭이',roa:'닭',cody:'개',pio:'돼지'};
export const zodiacChoices=Object.freeze(stageZodiacRoster.map(p=>Object.freeze({id:p.id,label:animalNames[p.id]+'띠'})));
export const recruitIcon=player=>stageZodiacFragment(player.id);
export const rosterPortrait=player=>player.id===stageDragon.id?dragonPreview(player.costumes[0]):zodiacIDs.has(player.id)?stageZodiacPortrait(player.id):arcadePortrait(player.portrait);
export const arcadePortrait=file=>asset('./arcade-players/'+file,import.meta.url).href;
export const arcadeOwns=(wallet,id)=>zodiacIDs.has(id)&&!!(wallet&&(wallet.zodiacStarter===id||wallet.arcadeRecruits?.includes(id)||ownsUnlock(wallet,'player:'+id)));
export const arcadeCanSelect=(wallet,id)=>arcadeOwns(wallet,id);
export function orderedArcadeRoster(wallet){
  const owned=[],locked=[];
  for(const player of selectableArcadePlayers){
    (arcadeOwns(wallet,player.id)?owned:locked).push(player);
  }
  return [...owned,...locked];
}
export const arcadeChoice=(wallet,id)=>arcadeCanSelect(wallet,id)?id:
  wallet?.zodiacStarter??selectableArcadePlayers.find(p=>arcadeOwns(wallet,p.id))?.id??null;
export const canChooseZodiac=wallet=>validWallet(wallet)&&!arcadeChoice(wallet,null);
export const chooseZodiacStarter=(wallet,id)=>canChooseZodiac(wallet)&&zodiacIDs.has(id)?{...wallet,zodiacStarter:id}:wallet;
export const FIRST_PIECE_CHANCE=.30;
export const newRecruitRun=()=>({target:null,pieces:0,nextPieceAt:null});
export function offerPlayerPiece(wallet,run,goals,firstRoll,pick,waitRoll){
  if(!arcadeChoice(wallet,null)||!run||run.pieces>=PIECES_TO_RECRUIT||!isArcadeItemMilestone(goals))return null;
  if(run.target){
    if(run.nextPieceAt==null||goals<run.nextPieceAt)return null;
  }else if(!(firstRoll>=0&&firstRoll<FIRST_PIECE_CHANCE))return null;
  const pool=stageRecruitPlayers.filter(p=>!arcadeOwns(wallet,p.id)&&(!run.target||p.id===run.target));
  if(!pool.length)return null;
  const card=pool[Math.max(0,Math.min(pool.length-1,Math.floor((pick||0)*pool.length)))];
  run.target=card.id;
  // In this match the character is fixed. Only the hidden ETA varies from here.
  // If the card is skipped, the same missing piece will be offered again.
  run.nextPieceAt=goals+(waitRoll<.5?10:20);
  return card;
}
export function buyCompletedRecruit(wallet,run,id){
  if(!arcadeChoice(wallet,null)||!canBuyCompletedRecruit(wallet)||!run||run.target!==id||run.pieces!==PIECES_TO_RECRUIT||arcadeOwns(wallet,id)||!stageRecruitPlayers.some(p=>p.id===id))return wallet;
  return buyUnlock(wallet,'player:'+id,PLAYER_RECRUIT_COST);
}

async function image(file){
  const i=new Image();
  i.src=arcadePortrait(file);
  await i.decode();
  return i;
}
export async function loadArcadeRosterPlayer(id,savedTone,costumeId){
  if(zodiacIDs.has(id))return loadStageZodiac(id);
  if(id===stageSnake.id)return loadStageSnake();
  if(id===stageDragon.id)return loadStageDragon(costumeId);
  if(id===stageFittingPlayer.id){
    const [spec,atlasImage,gripImage]=await Promise.all([
      fetch(arcadePortrait('lara-fitting.json')).then(r=>{if(!r.ok)throw Error('Fitting metadata');return r.json()}),
      image('lara-fitting-atlas.png'),image('lara-fitting-grip.png')
    ]);
    if(spec.id!==id||spec.cellSize!==256||spec.hands.length!==16||
       [atlasImage,gripImage].some(im=>im.naturalWidth!==1024||im.naturalHeight!==1024))throw Error('Fitting art dimensions');
    return {...fitStagePresentation(spec),atlasImage,gripImage};
  }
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
