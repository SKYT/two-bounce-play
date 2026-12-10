import {stageZodiacRoster,stageZodiacPortrait,stageZodiacFragment,loadStageZodiac} from './stage-zodiac.js?v=roster-names-v1';
import {isArcadeItemMilestone} from './run-items.js';
import {ownsUnlock,grantCoins,balance,buyUnlock,validWallet} from './wallet.js';

export const PIECES_TO_RECRUIT=3;
export const PLAYER_RECRUIT_COST=100;
export const canBuyCompletedRecruit=wallet=>!!wallet&&balance(wallet)>=PLAYER_RECRUIT_COST;
export const SIGNUP_COINS=100;
export const grantSignupCoins=(wallet,identified)=>identified&&wallet?grantCoins(wallet,'signup:first-welcome',SIGNUP_COINS):wallet;
export const selectableArcadePlayers=stageZodiacRoster;
const zodiacIDs=new Set(stageZodiacRoster.map(p=>p.id));
export const stageRecruitPlayers=stageZodiacRoster;
const animalNames={riki:'쥐',bowen:'소',tyra:'호랑이',tori:'토끼','dre-v':'용','sera-v':'뱀',rein:'말',rami:'양',moni:'원숭이',roa:'닭',cody:'개',pio:'돼지'};
export const zodiacChoices=Object.freeze(stageZodiacRoster.map(p=>Object.freeze({id:p.id,label:animalNames[p.id]+'띠'})));
export const recruitIcon=player=>stageZodiacFragment(player.id);
export const rosterPortrait=player=>stageZodiacPortrait(player.id);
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

export async function loadArcadeRosterPlayer(id){
  if(!zodiacIDs.has(id))throw Error('Unknown release player');
  return loadStageZodiac(id);
}
