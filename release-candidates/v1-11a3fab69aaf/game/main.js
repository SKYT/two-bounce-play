import {startArcadeCardDeal} from './arcade-card-deal.js';
import {newArcadeLives,canAddArcadeBall,addArcadeBall} from './arcade-lives.js';
import {canEquipCoinBall,coinRunReward} from './coin-ball.js';
import {runPerks,newRunItems,offerRunItems,chooseRunItem,recordRunPoints,runMissLimit,arcadeScorePerk,equipArcadeDoubleScore,recordArcadePoints,isArcadeItemMilestone} from './run-items.js';
import {missionOf,missionCount,missionLabel,missionDescription,settleMission,missionWon,missionExhausted} from './missions.js';
import {enableDefense, chooseTechnique, techniques, wallLabel, defenseBand, matchesWall, difficulties, wallProfile, wallFor, difficultyOf} from './defense.js';
import {episodes, episodeUnlocked, storyGrants} from './episodes/index.js';
import {decodeWallet, balance, reconcileStory, settleFreeMatch, FREE_REWARD_CAP, ownsUnlock, AD_REWARD, AD_DAILY_CAP, adRemaining, settleAdReward,spendArcadeContinue,ARCADE_CONTINUE_COST} from './wallet.js';
import {shopItems, purchaseItem, addOwnedEditions} from './shop.js';
import {createRewardedAd} from './rewarded-ad.js';
import {createPerfMonitor, formatPerf} from './perf-monitor.js';
import {compositionCacheStats} from './compose.js';
import {asset} from './version.js';
import {zodiacChoices,canChooseZodiac,chooseZodiacStarter,orderedArcadeRoster,stageRecruitPlayers,recruitIcon,arcadeOwns,arcadeCanSelect,selectableArcadePlayers,arcadeChoice,offerPlayerPiece,buyCompletedRecruit,canBuyCompletedRecruit,PLAYER_RECRUIT_COST,newRecruitRun,PIECES_TO_RECRUIT,grantSignupCoins,SIGNUP_COINS,loadArcadeRosterPlayer,rosterPortrait} from './arcade-roster.js?v=roster-names-v1';
import {dragonPreview} from './stage-dragon.js?v=stage-motion-20-1';
import {storyProgress, resumeStory, checkpoint} from './story.js';
import {scene as baseScene, rules} from './defaults.js';
import {loadRoster, loadPortraits, addMannequinTrials} from './players.js';
import {stored, loadStorage, flush, isolateWebPlaytest} from './storage.js';
import {goalEffect,goalMilestone,nextGoalMilestone} from './goal-effects.js';
import {createRenderer} from './render.js?v=lara-fitting-scale-3';
import {newMatch, charge, cancelCharge, release, advance} from './match.js';
import {gaugeDuration,gaugeStage,shotGaugeFor,shotGaugeIdForMode} from './shot-gauge.js';
import {enableAudio, tone, swish, setMuted, isMuted, arcadeComboSound, pauseAudio, resumeAudio, startShotCharge, stopShotCharge, shotLaunchSound} from './audio.js';
import {mountShotControl,paintShotControl,lifeBallArt} from './shot-control.js';
import {renderArcadeRecords} from './arcade-records.js';
import {inToss, nativeStore, userKey, watchSafeArea, leaderboardReady, submitScore, openLeaderboard, log, rewardedAdAPI} from './toss.js';

const el = id => document.getElementById(id);

// A build-time marker selects the player entry; URL flags never enable tools in it.
const playerBuild = document.querySelector('meta[name="two-bounce-build"]')?.getAttribute?.('content') === 'player';
if (playerBuild && !inToss()) isolateWebPlaytest();
const params = new URLSearchParams(playerBuild ? '' : location.search);
const perfEnabled = params.get('perf') === '1';
const goalFXPreview = params.get('goalfx') === '1';
const simplePreview = playerBuild || params.get('home') === '1';
const itemPreview = params.get('items') === '1';
const gaugePreview = itemPreview || goalFXPreview || params.get('gauge') === '1';
const elementPreview = () => goalFXPreview && mode==='gauge';
// Free play remains rated; the query preview is a separate unrated mode.
const elementEffectsEnabled = () => mode==='free' || elementPreview() || (mode==='gauge' && itemPreview);
const perfStart = perfEnabled ? performance.now() : 0;
const perfMonitor = perfEnabled ? createPerfMonitor() : null;
let selectionStart = perfStart;
const perfPanel = el('perfPanel'), perfText = el('perfText');
perfPanel.hidden = !perfEnabled;
function renderPerf() {
  if (perfMonitor) renderPerfText();
}
function renderPerfText() {
  perfText.textContent = formatPerf(perfMonitor.snapshot(), compositionCacheStats(), /** @type {HTMLCanvasElement} */ (el('view')));
}
el('perfReset').onclick = () => { perfMonitor?.reset(); renderPerf(); };
const home = el('home'), court = el('court'), canvas = el('view'), button = el('shoot');
const status = el('status'), retry = el('retry');
const runItemDialog=/** @type {HTMLDialogElement} */ (el('runItemDialog'));
runItemDialog.oncancel=e=>e.preventDefault();
const play = /** @type {HTMLButtonElement} */ (el('play'));
const lobby = el('lobby');
const storyStart = /** @type {HTMLButtonElement} */ (el('storyStart'));
const freeStart = /** @type {HTMLButtonElement} */ (el('freeStart'));
const simpleHome=el('simpleHome'), simpleSettings=el('simpleSettings');
const simpleStart=/** @type {HTMLButtonElement} */ (el('simpleStart'));
const simpleSettingsButton=el('simpleSettingsButton'), settingsClose=el('simpleSettingsClose'), simpleSound=el('simpleSound');
const simpleVibration=el('simpleVibration');
let vibration=true;
const vibrate=pattern=>{if(vibration) navigator.vibrate?.(pattern);};
function showVibration(){
  simpleVibration.textContent=vibration?'진동 켜짐':'진동 꺼짐';
  simpleVibration.setAttribute('aria-pressed',String(vibration));
}
simpleVibration.onclick=()=>{if(!platformReady)return;vibration=!vibration;stored.setVibration(vibration);showVibration();};
simpleHome.hidden=!simplePreview;
const exitDialog=/** @type {HTMLDialogElement} */ (el('exitDialog'));
let exitPauseAt=null;
if (simplePreview) {
  document.body.dataset.simpleStart='true';
  const art=/** @type {HTMLImageElement} */ (simpleHome.querySelector('img'));
  if(art?.dataset.src) art.src=asset('./art/arcade-court.webp',import.meta.url).href;
  const leave=el('leave');
  if(playerBuild){
    leave.setAttribute('aria-label','뒤로');
    leave.innerHTML='<span class="arcade-back-icon" aria-hidden="true"><svg viewBox="0 0 20 20" fill="none"><path d="M9 4l-6 6 6 6m-6-6h14" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  } else leave.textContent='‹ 뒤로';
  const scenery=/** @type {HTMLImageElement} */ (el('arcadeScenery'));
  scenery.src=asset('./art/arcade-play.webp',import.meta.url).href;
  scenery.hidden=false;
  mountShotControl(button);
  button.setAttribute('aria-label','점프 · 꾹 눌렀다 놓기');
  court.prepend(el('leave'));
  lobby.setAttribute('aria-label','투바운드 시작 화면');
  lobby.removeAttribute('aria-labelledby');
}
function armPreviewBack() {
  if (!history.state?.twoBounceStep) history.pushState({twoBounceStep:true},'');
}
function disarmPreviewBack() {
  if (history.state?.twoBounceStep) history.back();
}
const rosterPanel=el('arcadeRosterPanel'), rosterOpen=el('arcadeRosterOpen');
const rosterGrid=el('arcadeRosterGrid'), rosterNote=el('arcadeRosterNote');
const costumePanel=el('arcadeCostumePanel'),costumeEquip=el('arcadeCostumeEquip');
const rosterIds=['arcadeRosterHeading','arcadeRosterBalance','arcadeRosterGrid','arcadeRosterNote'];
let costumePlayer=null,costumePreviewId=null,costumeBusy=false;
function showArcadeCostumes(player=null,focus=true){
  costumePlayer=player;
  costumePanel.hidden=!player;
  for(const id of rosterIds)el(id).hidden=!!player;
  if(!player){
    setSettingsPage('arcadeRosterHeading','선수 도감 닫기');
    if(!rosterPanel.hidden)renderArcadeRoster();
    if(focus)rosterGrid.querySelector('button[aria-pressed="true"]')?.focus();
    return;
  }
  costumePreviewId=player.costumes.find(c=>c.id===stored.costume(player.id))?.id??player.costumes[0].id;
  setSettingsPage('arcadeCostumeHeading','코스튬 닫기');
  el('arcadeCostumeHeading').textContent=player.name;
  el('arcadeCostumeStatus').hidden=true;
  const options=el('arcadeCostumeOptions');options.replaceChildren();
  for(const outfit of player.costumes){
    const option=document.createElement('button'),img=document.createElement('img'),label=document.createElement('span');
    option.type='button';option.dataset.costume=outfit.id;
    img.src=dragonPreview(outfit);img.alt='';label.textContent=outfit.name;
    option.append(img,label);options.append(option);
    option.onclick=()=>{if(!costumeBusy){costumePreviewId=outfit.id;el('arcadeCostumeStatus').hidden=true;renderArcadeCostumes();}};
  }
  renderArcadeCostumes();
  if(focus) options.querySelector('[aria-pressed="true"]')?.focus();
}
function renderArcadeCostumes(){
  const draft=costumePlayer?.costumes.find(c=>c.id===costumePreviewId);
  if(!draft)return;
  const equippedId=stored.costume(costumePlayer.id)??costumePlayer.costumes[0].id;
  const equipped=arcadeChoice(wallet,stored.arcadePlayer())===costumePlayer.id&&equippedId===draft.id;
  const img=el('arcadeCostumePreview');
  img.src=dragonPreview(draft);
  el('arcadeCostumeName').textContent=draft.name;
  for(const option of el('arcadeCostumeOptions').children){
    option.setAttribute('aria-pressed',String(option.dataset.costume===draft.id));
    option.disabled=costumeBusy;
  }
  costumeEquip.textContent=costumeBusy?'장착 중…':equipped?'장착됨':'장착';
  costumeEquip.disabled=equipped||costumeBusy;
  settingsClose.disabled=costumeBusy;
}
costumeEquip.onclick=async()=>{
  if(!costumePlayer||costumeBusy||arcadeLoading)return;
  const {id}=costumePlayer,choice=costumePreviewId;
  const oldPlayer=arcadeChoice(wallet,stored.arcadePlayer()),oldCostume=stored.costume(id)??costumePlayer.costumes[0].id;
  costumeBusy=true;renderArcadeCostumes();
  let message;
  try {
    if(!await bootArcadePlayer(id,choice)){
      await bootArcadePlayer(oldPlayer);
      message='의상을 불러오지 못했어요. 기존 선택을 유지했어요.';
    }else if(stored.setCostume(id,choice)&&stored.setArcadePlayer(id)&&await flush()){
      message='장착 완료 · 다음 경기부터 적용돼요.';
    }else{
      stored.setCostume(id,oldCostume);stored.setArcadePlayer(oldPlayer);await flush();
      await bootArcadePlayer(oldPlayer);
      message='선택을 저장하지 못했어요. 다시 시도해 주세요.';
    }
  } finally {costumeBusy=false;}
  if(costumePlayer?.id!==id)return;
  const status=el('arcadeCostumeStatus');
  status.textContent=message;status.hidden=false;renderArcadeCostumes();
};
const settingsIds=['arcadeSettingsTitle','simpleSound','simpleVibration'];
rosterOpen.hidden=!playerBuild;
function showArcadeRoster(open,focus=true){
  rosterPanel.hidden=!open;
  rosterOpen.hidden=open||!playerBuild;
  for(const id of settingsIds) el(id).hidden=open;
  showArcadeCostumes(null,false);
  setSettingsPage(open?'arcadeRosterHeading':'arcadeSettingsTitle',open?'선수 도감 닫기':'설정 닫기');
  if(open)rosterGrid.scrollTop=0;
  if(focus)(open?settingsClose:rosterOpen).focus();
}
function renderArcadeRoster(){
  if(!playerBuild||rosterPanel.hidden||costumePlayer)return;
  el('arcadeRosterBalance').textContent=wallet?'보유 코인 '+balance(wallet):'보유 코인 확인 중';
  rosterGrid.replaceChildren();
  for(const p of orderedArcadeRoster(wallet)){
    const card=document.createElement('button'),pic=document.createElement('img'),name=document.createElement('strong'),label=document.createElement('small');
    card.type='button';card.dataset.player=p.id;
    const unlocked=arcadeCanSelect(wallet,p.id);
    const picked=arcadeChoice(wallet,stored.arcadePlayer())===p.id;
    card.dataset.locked=String(!unlocked);
    card.disabled=!unlocked||arcadeLoading;
    if(!unlocked)card.setAttribute('aria-label','미영입 선수');
    card.setAttribute('aria-pressed',String(picked));
    pic.src=rosterPortrait(p);pic.alt='';pic.loading='lazy';pic.decoding='async';
    name.textContent=unlocked?p.name:'???';
    label.textContent=!unlocked?'조각으로 해금':picked?'선택 중':'선택 가능';
    card.append(pic,name,label);
    rosterGrid.append(card);
    card.onclick=async()=>{
      if(!arcadeCanSelect(wallet,p.id)||arcadeLoading)return;
      if(p.costumes?.length>1){showArcadeCostumes(p);return;}
      const ok=await bootArcadePlayer(p.id);
      if(ok&&stored.setArcadePlayer(p.id)){
        const saved=await flush();
        rosterNote.textContent=saved?p.name+' · 다음 경기부터 적용':'선택을 저장하지 못했어요. 다시 선택해 주세요.';
      }else if(ok){
        rosterNote.textContent='선택을 저장하지 못했어요.';
      }else rosterNote.textContent='선수 리소스를 불러오지 못했어요.';
      renderArcadeRoster();
    };
  }
  renderStageFragmentGallery();
}
rosterOpen.onclick=()=>{
  rosterNote.textContent=(signupGranted?'가입 축하 '+SIGNUP_COINS+'코인을 받았어요. ':'')+(wallet?.zodiacStarter?selectableArcadePlayers.find(p=>p.id===wallet.zodiacStarter).name+'는 내 띠로 받은 첫 선수예요. ':'')+'같은 경기에서 선수 조각 3개를 모으면 영입할 수 있어요.';
  showArcadeRoster(true);
};
const stageFragmentGallery=el('stageFragmentGallery');
function renderStageFragmentGallery(){
  const owned=stageRecruitPlayers.filter(p=>p.id!==wallet?.zodiacStarter&&arcadeOwns(wallet,p.id));
  stageFragmentGallery.hidden=!owned.length;
  if(!stageFragmentGallery.open)return;
  const grid=el('stageFragmentGrid');
  grid.replaceChildren();
  for(const p of owned){
    const card=document.createElement('div'),img=document.createElement('img'),name=document.createElement('strong');
    img.src=recruitIcon(p);img.alt='';img.width=33;img.height=33;img.loading='lazy';
    name.textContent=p.name+' 조각';
    card.dataset.fragment=p.id;card.append(img,name);grid.append(card);
  }
}
stageFragmentGallery.ontoggle=renderStageFragmentGallery;
function setSettingsPage(heading,label){
  simpleSettings.setAttribute('aria-labelledby',heading);
  settingsClose.setAttribute('aria-label',label);
  settingsClose.disabled=false;
}
function showSimpleSettings(open) {
  showArcadeRoster(false,false);
  for(const id of ['arcadeTitle','arcadeScore','arcadeActions']) el(id).inert=open;
  simpleSettings.hidden=!open;
  (open?settingsClose:simpleSettingsButton).focus();
}
simpleSettingsButton.onclick=()=>{armPreviewBack();showSimpleSettings(true);};
function closeSettingsLayer(fromHistory=false){
  if(simpleSettings.hidden)return;
  if(!costumePanel.hidden){
    if(fromHistory)armPreviewBack();
    if(!costumeBusy)showArcadeCostumes();
  }else if(!rosterPanel.hidden){
    if(fromHistory)armPreviewBack();
    showArcadeRoster(false);
  }else{
    showSimpleSettings(false);
    if(!fromHistory)disarmPreviewBack();
  }
}
settingsClose.onclick=()=>closeSettingsLayer();
simpleSettings.addEventListener('keydown',event=>{
  if(event.key==='Escape'){
    event.preventDefault();closeSettingsLayer();return;
  }
  if(event.key!=='Tab')return;
  const available=[...simpleSettings.querySelectorAll('button:not(:disabled),summary')]
    .filter(node=>node.getClientRects().length>0);
  const first=available[0],last=available.at(-1);
  if(event.shiftKey&&event.target===first){event.preventDefault();last?.focus();}
  else if(!event.shiftKey&&event.target===last){event.preventDefault();first?.focus();}
});
simpleSound.onclick=()=>{if(platformReady)el('sound').click();};
const itemBack=el('runItemBack');
itemBack.hidden=playerBuild||!simplePreview;
itemBack.onclick=()=>previewBack();
const defenseStart = /** @type {HTMLButtonElement} */ (el('defenseStart'));
const defenseControls=el('defenseControls'), wallHint=el('wallHint');
let practiceDifficulty='standard';
const difficultyButtons={easy:el('defenseEasy'),standard:el('defenseStandard'),challenge:el('defenseChallenge')};
function renderDifficulty() {
  for(const [id,button] of Object.entries(difficultyButtons))
    button.setAttribute('aria-pressed',String(id===practiceDifficulty));
  el('defensePattern').textContent=difficulties[practiceDifficulty].pattern.map(wallLabel).join(' → ');
}
for(const [id,button] of Object.entries(difficultyButtons))button.onclick=()=>{
  if(lobby.hidden)return;
  practiceDifficulty=difficultyOf(id);renderDifficulty();
};
if (!playerBuild) renderDifficulty();
const normalShot=/** @type {HTMLButtonElement} */ (el('normalShot'));
const specialShot=/** @type {HTMLButtonElement} */ (el('specialShot'));
let mode = 'free', returnToLocker = false, resultAt = 0;
let hintSeen = false, markNextSpot = false;
let episodeIndex = 0, episode = episodes[0].content, lastGrant = 0;
let progress = storyProgress(null);
let platformReady = false;
let wallet = null, walletNotice = '불러오는 중', walletEpoch = 0, freeRun = 0, lastRewardFailed = false;
const readEpisode = id => platformReady ? stored.story(id) : null;
const episodeId = () => episodes[episodeIndex].id;
const canOpen = index => episodeUnlocked(index, readEpisode);

const walletBalance = el('walletBalance');
const shopPanel = el('unlockShop'), shopList = el('shopItems'), shopStatus = el('shopStatus');
const shopBack = /** @type {HTMLButtonElement} */ (el('shopBack'));
const shopRetry = /** @type {HTMLButtonElement} */ (el('shopRetry'));
const openShop = /** @type {HTMLButtonElement} */ (el('openShop'));
const shopDocument = document;
let shopRoster = null, shopBusy = false;
let adAccountReady = false, adMessage = '';
const adPanel = el('adReward'), adStatus = el('adRewardStatus');
const adButton = /** @type {HTMLButtonElement} */ (el('watchRewardAd'));
const adAPI = playerBuild ? null : rewardedAdAPI();
const rewardedAd = createRewardedAd(adAPI, renderAd);
function renderAd() {
  adPanel.hidden = !adAPI || !adAccountReady;
  if (adPanel.hidden || shopPanel.hidden) return;
  const remaining = adRemaining(wallet);
  adButton.disabled = shopBusy || !!walletNotice || !remaining || rewardedAd.phase === 'loading' || rewardedAd.phase === 'showing';
  adButton.textContent = rewardedAd.phase === 'ready' ? '테스트 광고 보고 '+AD_REWARD+'코인 받기' :
    rewardedAd.phase === 'loading' ? '광고 준비 중' : rewardedAd.phase === 'showing' ? '광고 시청 중' : '테스트 광고 준비';
  adStatus.textContent = '오늘 남은 보상 '+remaining+' / '+AD_DAILY_CAP+'회 · '+(adMessage || rewardedAd.note || '선택 사항 · 게임만으로도 코인을 획득할 수 있어요.');
}
adButton.onclick = () => {
  if (shopPanel.hidden || shopBusy || !adAccountReady || walletNotice || !adRemaining(wallet)) return;
  adMessage = '';
  if (rewardedAd.phase !== 'ready') { rewardedAd.prepare(); return; }
  shopBusy = true;
  renderShop();
  const run = (wallet.ads?.through??0)+1;
  let saved = Promise.resolve(false);
  const started = rewardedAd.show(() => {
    const next = settleAdReward(wallet,run);
    if (next === wallet) return;
    // Stage exactly once when the SDK confirms reward, not when the ad closes.
    wallet = next;
    ++walletEpoch;
    walletNotice = '저장 확인 중';
    const staged = stored.setWallet(next);
    renderWallet();
    saved = staged ? flush() : Promise.resolve(false);
  }, async ({earned,reason}) => {
    const ok = earned && await saved;
    if (earned) {
      walletNotice = ok ? '' : '저장 확인 실패 · 다시 확인해 주세요';
      adMessage = ok ? '+'+AD_REWARD+'코인 지급 완료' : '보상 저장을 다시 확인해 주세요.';
    } else adMessage = reason === 'dismissed' ? '보상 조건을 충족하지 않았어요.' : '광고를 완료하지 못했어요. 다시 준비해 주세요.';
    shopBusy = false;
    renderWallet();
  });
  if (!started) { shopBusy = false; renderShop(); }
};
function renderShop() {
  if (shopPanel.hidden || !shopRoster) return;
  renderAd();
  shopList.replaceChildren();
  shopBack.disabled = shopBusy;
  shopRetry.hidden = !wallet || !walletNotice || walletNotice === '저장 확인 중';
  shopRetry.disabled = shopBusy;
  shopStatus.textContent = !wallet ? '코인 장부를 확인할 수 없어 해금할 수 없어요.' :
    shopBusy || walletNotice ? walletNotice || '저장 확인 중' : '보유 코인 '+balance(wallet);
  for (const item of shopItems(shopRoster)) {
    const row = shopDocument.createElement('article'), title = shopDocument.createElement('strong');
    const detail = shopDocument.createElement('p'), action = shopDocument.createElement('button');
    const owned = ownsUnlock(wallet,item.id);
    title.textContent = item.name;
    detail.textContent = item.description;
    action.type = 'button';
    action.dataset.sku = item.id;
    action.textContent = owned ? '보유 · 적용하기' : item.price+'코인 해금';
    action.disabled = shopBusy || !wallet || !!walletNotice || (!owned && balance(wallet)<item.price);
    action.onclick = () => {
      if (shopBusy || !wallet || walletNotice) return;
      if (ownsUnlock(wallet,item.id)) {
        // Reload only after confirmation. The new roster is built from saved ownership.
        location.assign(location.pathname+'?player='+encodeURIComponent(item.player)+'&costume='+encodeURIComponent(item.outfit));
        return;
      }
      const next = purchaseItem(wallet,shopRoster,item.id);
      if (next !== wallet) return saveShopWallet(next);
    };
    row.append(title,detail,action);
    shopList.append(row);
  }
}
async function saveShopWallet(next) {
  if (shopBusy || !wallet || shopPanel.hidden) return;
  shopBusy = true;
  if (!stored.setWallet(next)) {
    shopBusy = false;
    walletNotice = '저장 실패 · 다시 확인해 주세요';
    renderWallet();
    return;
  }
  wallet = next;
  ++walletEpoch; // invalidate any previous reward notification
  walletNotice = '저장 확인 중';
  renderWallet();
  const ok = await flush();
  walletNotice = ok ? '' : '저장 확인 실패 · 다시 확인해 주세요';
  shopBusy = false;
  renderWallet();
}
openShop.onclick = () => {
  if (!shopRoster || lobby.hidden) return;
  lobby.hidden = true;
  shopPanel.hidden = false;
  preview?.pause();
  adMessage = '';
  renderShop();
  if (adAccountReady && adRemaining(wallet) && !walletNotice) rewardedAd.prepare();
  shopBack.focus();
};
shopBack.onclick = () => { if (!shopBusy) showMenu(false); };
shopRetry.onclick = () => { if (wallet && walletNotice && !shopBusy) return saveShopWallet(wallet); };
function renderWallet() {
  walletBalance.textContent = wallet ? '보유 코인 '+balance(wallet)+(walletNotice ? ' · '+walletNotice : '') : '코인 '+walletNotice;
  renderShop();
  if(playerBuild){
    const total=wallet?balance(wallet):null;
    const label=total===null?'보유 코인 확인 중':'보유 코인 '+total;
    for(const id of ['arcadeBank','arcadeCourtBank']){
      const hud=el(id);
      hud.textContent='×'+(total??'…');
      hud.setAttribute('aria-label',label);
    }
    renderArcadeRoster();
  }
}
function commitWallet(next) {
  if (!wallet || next === wallet) return 0;
  if (!stored.setWallet(next)) {
    walletNotice = '저장 실패';
    lastRewardFailed = true;
    renderWallet();
    return 0;
  }
  const delta = balance(next)-balance(wallet);
  wallet = next;
  const epoch = ++walletEpoch;
  walletNotice = '저장 확인 중';
  renderWallet();
  void flush().then(ok => {
    if (epoch !== walletEpoch) return;
    walletNotice = ok ? '' : '저장 확인 실패 · 재실행 시 유실 가능';
    if (!ok) lastRewardFailed = true;
    renderWallet();
  });
  return delta;
}

function dialogue(id, lines) {
  const box = el(id);
  box.replaceChildren();
  for (const [speaker,text] of lines) {
    const row = document.createElement('p'), name = document.createElement('b');
    name.textContent = speaker;
    row.append(name, text);
    box.append(row);
  }
  box.hidden = !lines.length;
}
function renderStoryMap() {
  const list=el('episodeList');
  list.replaceChildren();
  let count=0;
  for(const [index,entry] of episodes.entries()) {
    const unlocked=canOpen(index), state=readEpisode(entry.id);
    const cleared=unlocked&&state?.cleared===true;
    if(cleared)count++;
    const btn=document.createElement('button'), title=document.createElement('strong'), detail=document.createElement('small');
    btn.type='button';btn.disabled=!unlocked;
    btn.setAttribute('aria-current',index===episodeIndex?'step':'false');
    title.textContent=(index+1)+'. '+entry.content.title;
    detail.textContent=(!unlocked?'잠김':cleared?'클리어':state?.attempt?'이어하기':'도전 가능')+' · '+entry.rewardCoins+'코인';
    btn.append(title,detail);
    btn.onclick=()=>{if(!lobby.hidden&&chooseEpisode(index))el('episodeMap').removeAttribute('open');};
    list.append(btn);
  }
  el('storyMapCount').textContent=count+'/'+episodes.length;
  el('storyComplete').hidden=count!==episodes.length;
}
function renderEpisode() {
  el('episodeTitle').textContent = episode.title;
  el('episodeChapter').textContent = episode.chapter;
  el('episodeCover').setAttribute('src', asset(episode.cover, import.meta.url).href);
  el('episodeObjective').textContent = rules.misses+'번 실패하기 전에 '+missionDescription(episode)+' 달성.'+('defenseIntro' in episode ? ' '+episode.defenseIntro : '');
  dialogue('openingLines', episode.opening);
  el('episodePosition').textContent = (episodeIndex+1)+' / '+episodes.length;
  const prev = /** @type {HTMLButtonElement} */ (el('prevEpisode'));
  const next = /** @type {HTMLButtonElement} */ (el('nextEpisode'));
  prev.disabled = !canOpen(episodeIndex-1);
  next.disabled = !canOpen(episodeIndex+1);
  next.textContent = episodeIndex+1 >= episodes.length ? '마지막 경기' : next.disabled ? '다음 경기 잠김' : '다음 경기';
  const amount = storyGrants(readEpisode).reduce((sum, grant) => sum+grant.coins,0);
  el('storyRewards').textContent = '첫 클리어 보상 '+episodes[episodeIndex].rewardCoins+'코인 · 누적 보상 '+amount+'코인';
  renderStoryMap();
}
function chooseEpisode(index, remember = true) {
  if (playerBuild || !canOpen(index)) return false;
  episodeIndex = index;
  episode = episodes[index].content;
  progress = storyProgress(readEpisode(episodeId()), episode.targetGoals, missionOf(episode));
  if (remember) { stored.setStoryEpisode(episodeId()); void flush(); }
  renderEpisode();
  if (draw && !storyStart.disabled) storyStart.textContent = storyLabel();
  return true;
}
el('prevEpisode').onclick = () => {if(!lobby.hidden)chooseEpisode(episodeIndex-1);};
el('nextEpisode').onclick = () => {if(!lobby.hidden)chooseEpisode(episodeIndex+1);};
el('resultNext').onclick = () => {
  if (mode === 'story' && !el('resultNext').hidden && !el('gameOver').hidden && progress.cleared && chooseEpisode(episodeIndex+1)) showMenu(false);
};

function saveProgress(attempt, cleared = progress.cleared) {
  progress = {cleared, attempt};
  const saved = stored.setStory(progress, episodeId());
  if (saved && cleared && wallet) {
    const next = reconcileStory(wallet, storyGrants(readEpisode));
    if (next !== wallet) {
      lastGrant = commitWallet(next);
      // The checkpoint and wallet are staged before a single native snapshot.
      if (wallet === next) return;
    }
  } else if (cleared && !saved) lastRewardFailed = true;
  // A settled story checkpoint must reach native storage without waiting for the debounce.
  void flush();
}
function storyLabel() {
  if (progress.attempt) return episodeIndex === 0 ? '스토리 이어하기' : episodes[episodeIndex].label+' 이어하기';
  return episodes[episodeIndex].label+(progress.cleared ? ' 다시 하기' : ' 시작');
}
const readyText = '자유투 라인 · 꾹 누르고 목표 띠에서 놓으세요';
let best = 0, matchBest = 0;   // best is read once the save is loaded (startPlatform)
let game, draw, frameId, input = null;
let hiddenAt = null, creatorController = null;
let scene = baseScene;

function updateDefense() {
  const d=game?.defense;
  defenseControls.hidden=!d||game.phase==='over'||!!resultAt;
  if(defenseControls.hidden)return;
  const ready=game.phase==='ready';
  normalShot.disabled=!ready;
  specialShot.hidden=!d.skill;
  specialShot.disabled=!ready||!d.skill;
  normalShot.setAttribute('aria-pressed',String(d.technique==='normal'));
  specialShot.setAttribute('aria-pressed',String(d.technique===d.skill));
  specialShot.textContent=d.skill?techniques[d.skill].label:'특수 슛 없음';
  const effective=defenseBand(game.band,d,rules.targetWidth);
  const windowMs=Math.round((effective.high-effective.low)*rules.chargeMs);
  const skill=d.skill?techniques[d.skill].label:'기본 슛';
  const profile=wallProfile(d.wall);
  const timing=d.wall==='open'||matchesWall(d)&&profile.matched===1?'일반 성공 구간':
    d.wall==='double'?'초정밀 조준':matchesWall(d)?'정밀 조준':'PERFECT 필요';
  wallHint.textContent=profile.label+' · '+profile.hint+' | 선수 기술: '+skill+' | '+timing+' · '+windowMs+'ms';
  // attempts increases on release, so the next wall is already determined in flight.
  const upcoming=wallFor(game.attempts+(game.phase==='ready'||game.phase==='hold'?1:0),d.difficulty);
  el('nextWallHint').textContent='다음 슛: '+wallLabel(upcoming);
}
normalShot.onclick=()=>{if(!court.hidden&&!resultAt&&chooseTechnique(game,'normal'))updateDefense();};
specialShot.onclick=()=>{if(!court.hidden&&!resultAt&&game?.defense&&chooseTechnique(game,game.defense.skill))updateDefense();};

let arcadeLoading=false,recruitBusy=false,signupGranted=false,coinCueTimer=null,lastPendingCoins=0;
let beforeRoundSwap=null,arcadeEndPending=false,arcadeContinueBusy=false,scoreBonusTimer=null;
const arcadeContinueButton=/** @type {HTMLButtonElement} */ (el('arcadeContinueRun'));
function canContinueArcade(){
  return playerBuild&&mode==='free'&&!!wallet&&!walletNotice&&balance(wallet)>=ARCADE_CONTINUE_COST&&game?.runItems?.continued!==true;
}
function finalizeArcadeEnd(){
  if(!arcadeEndPending)return;
  arcadeEndPending=false;
  arcadeContinueButton.hidden=true;
  if(wallet&&freeRun)lastGrant=commitWallet(settleFreeMatch(wallet,freeRun,game.goals,game.coinBallAt,true));
  el('resultReward').textContent=wallet?'자유 플레이 보상 +'+lastGrant+'코인':'코인 저장을 확인할 수 없어요.';
  const info=el('arcadePieceResult'), run=game.recruitRun;
  const name=stageRecruitPlayers.find(p=>p.id===run?.target)?.name;
  info.hidden=!run?.pieces;
  info.textContent=run?.pieces===PIECES_TO_RECRUIT?(arcadeOwns(wallet,run.target)?name+' 영입 완료':name+' 조각 3/3 · 이번 판만 변경'):run?.pieces?name+' 조각 '+run.pieces+'/'+PIECES_TO_RECRUIT+' · 초기화':'';

  const points=game.runItems?.points??0;
  stored.recordArcadeScore(points);submitScore(points);void flush();
  log('game_over','event',{attempts:game.attempts,goals:game.goals,streak:matchBest,player:scene.player?.id??''});
}
arcadeContinueButton.onclick=async()=>{
  if(!arcadeEndPending||arcadeContinueBusy||!canContinueArcade())return;
  const previous=wallet,next=spendArcadeContinue(wallet,wallet.arcadeContinueSpent??0);
  if(next===wallet||!stored.setWallet(next))return;
  arcadeContinueBusy=true;arcadeContinueButton.disabled=true;
  if(!await flush()){
    stored.setWallet(previous);arcadeContinueBusy=false;arcadeContinueButton.disabled=false;
    el('resultReward').textContent='이어하기를 저장하지 못했어요. 다시 시도하거나 정산할 수 있어요.';
    return;
  }
  wallet=next;renderWallet();arcadeContinueBusy=false;
  arcadeEndPending=false;game.runItems.continued=true;
  game.arcadeLives=newArcadeLives();game.misses=0;
  game.phase='ready';game.since=performance.now();game.shot=null;game.goalAt=-Infinity;
  el('gameOver').hidden=true;el('resultReward').hidden=true;el('arcadePieceResult').hidden=true;
  arcadeContinueButton.hidden=true;button.hidden=false;
  status.textContent='이어하기 · 공 1개로 다시 시작';
  updateScore();button.focus();
  if(document.hidden)hiddenAt=performance.now();else frame(performance.now());
};
window.addEventListener('pagehide',()=>{if(!arcadeContinueBusy)finalizeArcadeEnd();});
function restoreRoundPlayer(){
  if(!beforeRoundSwap)return;
  scene=beforeRoundSwap.scene;draw=beforeRoundSwap.draw;beforeRoundSwap=null;
}
async function resolveRecruitForRound(id,buy){
  if(recruitBusy||beforeRoundSwap||!runItemDialog.open||game.runItems.pending===null)return 'inactive';
  const run=game;
  const active=()=>run===game&&!court.hidden&&runItemDialog.open&&run.runItems.pending!==null;
  recruitBusy=true;
  try{
    // Prepare the actual playable sprite before spending coins.
    const player=await loadArcadeRosterPlayer(id);
    const next={...baseScene,player};
    const render=await createRenderer(canvas,next,rules,simplePreview);
    if(!active())return 'inactive';
    if(buy&&!await saveCompletedRecruit(id))return 'save-failed';
    if(!active())return 'inactive';
    beforeRoundSwap={scene,draw};
    scene=next;draw=render;
    return 'ready';
  }catch{return 'load-failed';}
  finally{recruitBusy=false;}
}
async function saveCompletedRecruit(id){
  if(!wallet)return false;
  const previous=wallet,next=buyCompletedRecruit(wallet,game.recruitRun,id);
  if(next===wallet||!stored.setWallet(next))return false;
  const saved=await flush();
  if(saved)wallet=next;
  else stored.setWallet(previous);
  renderWallet();
  return saved;
}
function showRunItemOffer() {
  el('runItemHeading').textContent=game.goals+'골 · 이번 판 아이템 하나 선택';
  const cards=el('runItemCards');
  cards.replaceChildren();
  const recruitment=playerBuild&&mode==='free'?offerPlayerPiece(wallet,game.recruitRun,game.goals,Math.random(),Math.random(),Math.random()):null;
  const ballOffer=playerBuild&&mode==='free'&&canEquipCoinBall(game.coinBallAt,game.goals);
  const perkCount=3-Number(!!recruitment)-Number(ballOffer);
  // Keep a dependable retry perk while special cards take up the other slots.
  const alternate=game.goals%20===0;
  const priority=playerBuild?[runPerks[2],alternate?arcadeScorePerk:runPerks[0],alternate?runPerks[0]:arcadeScorePerk]:runPerks;
  const perks=priority.filter(perk=>!playerBuild||
    (perk.id!=='heart'||canAddArcadeBall(game.arcadeLives))&&
    (perk.id!=='score-double'||!game.runItems.doubleScore));
  const visiblePerks=perks.slice(0,perkCount);
  // If one-off items are exhausted, all three slots are still useful;
  // duplicate one remaining regular option rather than dealing an unusable card.
  while(playerBuild&&visiblePerks.length<perkCount)visiblePerks.push(perks.find(perk=>perk.id==='wide')??perks[0]);
  for(const perk of visiblePerks) {
    const card=document.createElement('button');
    card.type='button';card.dataset.perk=perk.id;
    const title=document.createElement('strong'), detail=document.createElement('span');
    const retryPerk=playerBuild&&perk.id==='heart';
    card.dataset.perk=retryPerk?'life-ball':perk.id;
    title.textContent=retryPerk?'목숨 공 +1':perk.label;
    detail.textContent=retryPerk?'공을 하나 더 받아요. 슛에 실패할 때마다 공 하나를 써요.':perk.description;
    card.append(title,detail);
    card.onclick=()=>{
      if(recruitBusy||!runItemDialog.open||game.runItems.pending===null)return;
      if(retryPerk){
        if(!addArcadeBall(game.arcadeLives))return;
        game.runItems.pending=null;
      }else if(perk.id==='score-double'){
        if(!equipArcadeDoubleScore(game.runItems))return;
      }else if(!chooseRunItem(game.runItems,perk.id))return;
      runItemDialog.close();
      status.textContent=retryPerk?'목숨 공 하나 추가 · 다음 슛':perk.label+' 적용 · 다음 슛';
      updateScore();button.focus();
    };
    cards.append(card);
  }
  if(ballOffer){
    const card=document.createElement('button'),title=document.createElement('strong'),detail=document.createElement('span');
    card.type='button';card.dataset.perk='coin-ball';
    title.textContent='🔵 2배 코인 공';
    detail.textContent='이후 득점마다 2코인 · 경기 종료 시 적립';
    card.append(title,detail);cards.append(card);
    card.onclick=()=>{
      if(recruitBusy||!runItemDialog.open||game.runItems.pending===null||!canEquipCoinBall(game.coinBallAt,game.goals))return;
      game.coinBallAt=game.goals;game.runItems.pending=null;
      button.dataset.coinBall='true';runItemDialog.close();
      status.textContent='2배 코인 공 적용 · 다음 골부터 +2코인';updateScore();button.focus();
    };
  }
  if(recruitment){
    const card=document.createElement('button'),label=document.createElement('strong'),detail=document.createElement('span');
    card.type='button';card.dataset.recruit=recruitment.id;
    const number=game.recruitRun.pieces+1;
    label.textContent=recruitment.name+' 조각 '+number+'/'+PIECES_TO_RECRUIT;
    detail.textContent=number===PIECES_TO_RECRUIT?'무료 조각 완성 · 이번 판 변경 또는 영입':'무료 조각 · 한 판에서 3개 모으기';
    const portrait=document.createElement('img'),copy=document.createElement('span');
    portrait.src=recruitIcon(recruitment);portrait.alt='';
    portrait.width=44;portrait.height=44;
    copy.className='arcade-recruit-copy';copy.append(label,detail);
    card.append(portrait,copy);cards.append(card);
    card.onclick=()=>{
      if(recruitBusy||!runItemDialog.open||game.runItems.pending===null||card.disabled||game.recruitRun.pieces!==number-1)return;
      game.recruitRun.pieces=number;
      if(number===PIECES_TO_RECRUIT){updateScore();showCompletedRecruitOptions(recruitment);return;}
      game.runItems.pending=null;runItemDialog.close();
      status.textContent=recruitment.name+' 조각 '+number+'/'+PIECES_TO_RECRUIT+' · 다음 슛';
      updateScore();button.focus();
    };
  }
  runItemDialog.showModal();
  if(playerBuild){
    const pending=game.runItems.pending, run=game;
    startArcadeCardDeal({
      cards:Array.from(cards.querySelectorAll('button')),container:cards,dialog:runItemDialog,
      help:el('runItemHelp'),isCurrent:()=>run===game&&pending===game.runItems.pending
    });
  }
}

function recruitShowcase(recruitment,message,activate=null){
  const hero=document.createElement('button'),portrait=document.createElement('img'),caption=document.createElement('strong');
  hero.type='button';hero.className='arcade-recruit-showcase';hero.disabled=!activate;
  hero.setAttribute('aria-label',recruitment.name+' '+message+(activate?' · 경기로 돌아가기':''));
  portrait.src=rosterPortrait(recruitment);portrait.alt='';
  caption.textContent=message;hero.append(portrait,caption);
  if(activate){const cue=document.createElement('span');cue.textContent='캐릭터를 눌러 경기로';hero.append(cue);hero.onclick=activate;}
  return hero;
}
function showCompletedRecruitOptions(recruitment){
  const cards=el('runItemCards'),help=el('runItemHelp'),run=game;
  const trial=document.createElement('button'),buy=document.createElement('button');
  trial.type=buy.type='button';trial.dataset.recruitChoice='trial';buy.dataset.recruitChoice='buy';
  trial.textContent=recruitment.name+'로 변경 · 이번 판만';
  buy.textContent=recruitment.name+' 영입 · '+PLAYER_RECRUIT_COST+'코인';
  cards.dataset.dealPhase='decision';
  cards.replaceChildren(recruitShowcase(recruitment,'조각 완성!'),trial,buy);
  el('runItemHeading').textContent=recruitment.name+' 조각 3/3';
  const active=()=>run===game&&runItemDialog.open&&game.runItems.pending!==null;
  const ready=()=>active()&&!recruitBusy&&cards.dataset.dealPhase==='decision';
  const availability=()=>{
    trial.disabled=false;buy.disabled=!canBuyCompletedRecruit(wallet)||!!walletNotice;
    help.textContent='보유 '+(wallet?balance(wallet):0)+'코인 · '+(buy.disabled?'이번 판만 무료로 변경할 수 있어요.':'무료로 이번 판만 변경하거나, 영입해서 바로 합류할 수 있어요.');
  };
  const showResult=(title,statusText)=>{
    if(!active())return;
    cards.dataset.dealPhase='reward';
    el('runItemHeading').textContent=recruitment.name;
    help.textContent='';
    const hero=recruitShowcase(recruitment,title,()=>{
      if(!active()||cards.dataset.dealPhase!=='reward')return;
      cards.dataset.dealPhase='closing';
      const finish=()=>{
        if(!active()||cards.dataset.dealPhase!=='closing')return;
        game.runItems.pending=null;runItemDialog.close();
        status.textContent=statusText;updateScore();button.focus();
      };
      if(globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)finish();
      else setTimeout(finish,180);
    });
    hero.dataset.recruitFinish='true';cards.replaceChildren(hero);hero.focus();
  };
  const resolve=async permanent=>{
    if(!ready()||(permanent&&buy.disabled))return;
    trial.disabled=buy.disabled=true;
    const outcome=await resolveRecruitForRound(recruitment.id,permanent);
    if(!active())return;
    if(outcome==='ready'){
      showResult(permanent?'영입 완료!!':'이번 판 합류!!',recruitment.name+'로 변경 · '+(permanent?'영입 완료':'이번 판만'));
    }else{
      availability();
      help.textContent=outcome==='save-failed'?'영입을 저장하지 못했어요. 다시 시도해 주세요.':'선수를 불러오지 못했어요. 다시 시도해 주세요.';
    }
  };
  trial.onclick=()=>resolve(false);
  buy.onclick=()=>resolve(true);
  availability();trial.focus();
}

function paintArcadeLives(){
  const hud=el('arcadeLives');
  const count=playerBuild?(game?.arcadeLives?.balls??0):0;
  hud.hidden=!playerBuild;
  if(hud.dataset.count===String(count))return;
  hud.dataset.count=String(count);
  hud.setAttribute('aria-label','남은 공 '+count+'개');
  hud.replaceChildren(...Array.from({length:count},(_,i)=>{
    const token=document.createElement('span');
    token.className='arcade-life-ball';
    token.innerHTML=lifeBallArt(i);
    token.setAttribute('aria-hidden','true');
    return token;
  }));
}
// Short SVG matrix glyphs with an accessible text equivalent. The display updates
// only when its value changes; standing at ready never redraws the LEDs.
const coinGlyphs={
  '0':'111101101101111','1':'010110010010111','2':'111001111100111',
  '3':'111001111001111','4':'101101111001001','5':'111100111001111',
  '6':'111100111101111','7':'111001001001001','8':'111101111101111',
  '9':'111101111001111','+':'000010111010000',' ':'000000000000000'
};
function paintCoinDigits(node,value){
  if(node.dataset.value===value)return;
  node.dataset.value=value;
  const letters=value||'  ';
  let lit='',dim='';
  Array.from(letters,(ch,j)=>{
    const pixels=coinGlyphs[ch]||coinGlyphs[' '];
    for(let i=0;i<15;i++){
      const dot='M'+(j*17+i%3*4)+' '+(Math.floor(i/3)*4)+'h3v3h-3z';
      if(pixels[i]==='1')lit+=dot;else dim+=dot;
    }
  });
  const width=(letters.length-1)*17+11;
  node.innerHTML='<svg viewBox="0 0 '+width+' 19" width="'+width+'" height="19" shape-rendering="crispEdges"><path fill="#2a3a49" d="'+dim+'"/><path fill="currentColor" d="'+lit+'"/></svg>';
}
function paintCoinGain(increase=0){
  const value=increase?'+'+increase:'';
  el('arcadeCoinCue').textContent=value?value+' 코인':'';
  paintCoinDigits(el('arcadeCoinCueDigits'),value);
}
function updateScore() {
  paintArcadeLives();
  if(playerBuild){
    el('arcadeScoreValue').textContent=(game.runItems?.points??0).toLocaleString('ko-KR');
    el('arcadeScoreMultiplier').hidden=!game.runItems?.doubleScore;
  }
  const fragmentHud=el('arcadePieceStatus');
  const pr=game.recruitRun;
  fragmentHud.hidden=!playerBuild||!(pr?.pieces>0);
  if(!fragmentHud.hidden)fragmentHud.textContent=stageRecruitPlayers.find(p=>p.id===pr.target)?.name+' 조각 '+pr.pieces+'/'+PIECES_TO_RECRUIT;
  if(playerBuild){
    const earned=String(coinRunReward(game.goals,game.coinBallAt));
    el('arcadeRunCoins').textContent=earned;
    paintCoinDigits(el('arcadeRunCoinDigits'),earned);
  }
  el('score').textContent = game.goals+' / '+game.attempts+' 슛';
  el('missCount').textContent = '실패 '+game.misses+' / '+runMissLimit(rules.misses,game.runItems);
  el('records').textContent = mode === 'story' ? (missionOf(episode)?missionLabel(missionOf(episode))+' '+missionCount(game,missionOf(episode))+'/'+missionOf(episode).target+' · 슛 '+game.attempts+'/'+missionOf(episode).maxAttempts:'목표 '+episode.targetGoals+'골') : mode==='defense' ? '연습 '+game.streak+'연속 · 기록 미반영' : '현재 '+game.streak+'연속 · 최고 '+best+'연속';
  if (game.runItems) el('records').textContent=(mode==='free'?'현재 '+game.streak+'연속 · 최고 '+best+'연속 · ':game.streak+'연속 · ')+game.runItems.points+'점'+(playerBuild?' · 선택까지 '+(10-game.goals%10)+'골':game.goals<10?' · 선택까지 '+(10-game.goals)+'골':game.goals<30?' · 선택까지 '+(30-game.goals)+'골':'');
  else if (elementPreview()) el('records').textContent='다음 '+nextGoalMilestone(game.goals)+'골 · '+goalEffect(nextGoalMilestone(game.goals)).label;
  else if (mode==='gauge') el('records').textContent='속도 '+gaugeStage(game.goals)+'단계 · '+game.streak+'연속 · '+gaugeDuration(game.goals)+'ms';
  updateDefense();
}

function syncShotControl(now = performance.now()) {
  if (simplePreview && game) paintShotControl(button, game.phase, now-game.since,
    Boolean(court.hidden || document.hidden || exitDialog.open || runItemDialog.open || resultAt));
}

function reflect(event) {
  if (!event) return;
  if (event === 'firstBounce') {
    tone(155,.13); vibrate(10);
    if (mode === 'story') status.textContent = '첫 번째 바운드 · 공이 한 번 더 튑니다';
    return;
  }
  if (event === 'over') {
    if(playerBuild&&mode==='free'){
      arcadeEndPending=true;
      const decide=canContinueArcade();
      if(!decide)finalizeArcadeEnd();
      finishGame(false);
      arcadeContinueButton.hidden=!decide;
      arcadeContinueButton.disabled=false;
      arcadeContinueButton.textContent='이어하기 · '+ARCADE_CONTINUE_COST+'코인';
      if(decide)el('resultReward').textContent='이번 판 +'+coinRunReward(game.goals,game.coinBallAt)+'코인 · 홈으로 가면 정산';
    }else{
      if (mode === 'story') saveProgress(null);
      else if (mode==='free' && wallet && freeRun) lastGrant = commitWallet(settleFreeMatch(wallet,freeRun,game.goals));
      finishGame(false);
      if (mode === 'free') {stored.recordRun(matchBest);submitScore(matchBest);}
      if (mode!=='gauge') log('game_over', 'event', {attempts: game.attempts, goals: game.goals, streak: matchBest, player: scene.player?.id ?? ''});
    }
  }
  if (event === 'fumble') { input = null; delete button.dataset.pressed; if(simplePreview) stopShotCharge(); tone(180,.1); }
  if (event === 'release') { if(simplePreview) shotLaunchSound(); else tone(400,.07); }
  if (event === 'miss') tone(310,.13);
  if (event === 'blocked') { tone(180,.14); vibrate(18); }
  if (event === 'secondBounce' || event === 'freeThrow') { tone(125,.12); vibrate(10); }
  const basket=event==='perfect'||event==='goal';
  const milestone=elementEffectsEnabled()&&basket&&goalMilestone(game.goals)?goalEffect(game.goals):null;
  if (basket) {
    if(playerBuild&&mode==='free'){
      game.comboMax=game.streak>best;
      arcadeComboSound(game.comboMax);
    }
    if(playerBuild&&mode==='free'&&wallet){
      const pending=coinRunReward(game.goals,game.coinBallAt);
      if(pending>lastPendingCoins){
        const increase=pending-lastPendingCoins;
        lastPendingCoins=pending;
        clearTimeout(coinCueTimer);
        paintCoinGain(increase);
        const cue=el('arcadeCoinCue'), digits=el('arcadeCoinCueDigits');
        coinCueTimer=setTimeout(()=>{cue.textContent='';paintCoinDigits(digits,'');},1250);
      }
    }
    if (event === 'perfect') swish(); else if(!playerBuild)tone(740,.13);
    const combo=elementPreview()&&game.streak===3;
    vibrate((milestone||elementPreview()) ? event==='perfect'?[18,34,28]:milestone||combo?[28,38,20]:24 : [30,45,30]);
    if (milestone||combo) tone(milestone?1040:880,.12);
    matchBest = Math.max(matchBest, game.streak);
    if (mode === 'free' && game.streak > best) {
      best = game.streak;
      stored.setBest(best);
    }
  }
  const messages = {release:'슛', fumble:'타이밍 놓침 · 공을 놓쳤어요', miss:'림 · 다음 바운드를 보세요', blocked:'BLOCK · 수비벽에 막혔어요. 다음 바운드를 보세요',
    perfect:'PERFECT · 다음 바운드를 보세요', goal:'득점 · 다음 바운드를 보세요',
    secondBounce:'두 번째 바운드 · 이 자리에서 다음 슛', freeThrow:'범위 이탈 · 자유투 라인에서 다시 시작',
    ready:'다시 준비 · 목표 띠에서 놓으세요', over:'누적 3회 실패로 경기가 끝났어요.'};
  const timing = event==='release' ? game.shot?.gaugeTiming : null;
  status.textContent = milestone ? game.goals+'골 · '+milestone.palette+' '+milestone.label+'!' : timing==='perfect' ? 'PERFECT 타이밍 · 슛' : timing==='timed' ? '좋은 타이밍 · 슛' :
    timing==='early' ? '조금 빠름 · 슛' : timing==='late' ? '조금 늦음 · 슛' :
    shotGaugeFor(game.shotGauge).feedback && event==='fumble' ? '너무 늦음 · 빨강 전에 놓으세요' :
    shotGaugeFor(game.shotGauge).feedback && event==='ready' ? '다시 준비 · 초록에서 놓으세요' : playerBuild&&event==='over'?'남은 목숨 공이 없어요.':game.runItems&&event==='over'?'실패 한도에 도달했어요.':messages[event];
  if(game.runItems){
    if(playerBuild){
      recordArcadePoints(game.runItems,event,game.goals,game.streak);
      if(basket&&isArcadeItemMilestone(game.streak)){
        const bonus=el('arcadeScoreBonus');
        clearTimeout(scoreBonusTimer);
        bonus.textContent='연속 보너스 +500';
        scoreBonusTimer=setTimeout(()=>bonus.textContent='',1050);
      }
    }else recordRunPoints(game.runItems,event);
    if(offerRunItems(game.runItems,game.goals,event,playerBuild))showRunItemOffer();
  }
  if (mode === 'story') {
    if (event === 'secondBounce' || event === 'freeThrow' || event === 'ready') {
      if (!hintSeen && game.shot && !game.shot.hit && (event === 'secondBounce' || event === 'freeThrow')) {
        const line = episode.firstMiss[event];
        if (line?.length) {
          status.textContent = messages[event]+' · '+line[0]+' “'+line[1]+'”';
          markNextSpot = true;
        }
        hintSeen = true;
      }
      settleMission(game,missionOf(episode),event);
      if (missionWon(game,episode)) {
        saveProgress(null, true);
        resultAt = performance.now() + 750;
        button.hidden = true;
        status.textContent = '두 번째 바운드 · '+episodes[episodeIndex].label+' 목표 달성!';
      } else if(missionExhausted(game,episode)) {
        saveProgress(null);game.phase='over';finishGame(false);status.textContent='최대 슛 횟수에 도달했어요.';
      } else saveProgress(checkpoint(game, hintSeen));
    }
  }
  updateScore();
}

function finishGame(won) {
  if(simplePreview) stopShotCharge();
  input = null;
  button.hidden = true;
  el('resultTitle').textContent = mode === 'story' ? (won ? episode.successTitle : episode.failureTitle) : '게임 오버';
  el('result').textContent = game.attempts+'번 슛 · '+game.goals+'골'+(game.runItems?' · 이번 판 '+game.runItems.points.toLocaleString('ko-KR')+'점':'');
  dialogue('endingLines', mode === 'story' && won ? episode.ending : []);
  const reward = el('resultReward');
  if(arcadeEndPending)el('arcadePieceResult').hidden=true;
  reward.hidden = mode === 'gauge' || mode === 'defense' || (mode === 'story' && !won);
  defenseControls.hidden=true;
  reward.textContent = !wallet || lastRewardFailed ? '코인 저장을 확인할 수 없어요.' :
    mode === 'free' ? '자유 플레이 보상 +'+lastGrant+'코인' :
    lastGrant ? '첫 클리어 보상 +'+lastGrant+'코인' : '이미 첫 클리어 보상을 획득했어요.';
  el('resultNext').hidden = !(mode === 'story' && won && canOpen(episodeIndex+1));
  el('overLeaderboard').hidden = arcadeEndPending || mode !== 'free' || !leaderboardReady();
  el('gameOver').hidden = false;
  retry.focus();
}

function frame(now) {
  frameId = 0;
  if (document.hidden || court.hidden || hiddenAt !== null || exitDialog.open) return;
  if (resultAt && now >= resultAt) {
    resultAt = 0;
    game.phase = 'over';
    finishGame(true);
    return;
  }
  const started = perfMonitor ? performance.now() : 0;
  if (!resultAt) reflect(advance(game,now,scene.player.releaseMs));
  syncShotControl(now);
  draw(game,now,markNextSpot,elementEffectsEnabled(),playerBuild);
  if (perfMonitor?.sample(now,performance.now()-started)) renderPerf();
  if (game.phase !== 'over') frameId = requestAnimationFrame(frame);
}

function startGame(nextMode = mode, resume = false) {
  if (!draw || document.hidden || recruitBusy || (playerBuild && nextMode !== 'free')) return;
  restoreRoundPlayer();
  cancelAnimationFrame(frameId);
  hiddenAt = null;
  perfMonitor?.reset();
  mode = nextMode;
  resultAt = 0;
  lastGrant = 0;
  lastRewardFailed = false;
  arcadeEndPending=false;lastPendingCoins=0;delete button.dataset.coinBall;
  clearTimeout(coinCueTimer);
  el('arcadeCoinBoard').hidden=!playerBuild;
  if(playerBuild)paintCoinGain();
  el('arcadeCourtHud').hidden=!playerBuild;
  el('arcadeScoreHud').hidden=!playerBuild;
  clearTimeout(scoreBonusTimer);el('arcadeScoreBonus').textContent='';
  freeRun = mode === 'free' && wallet ? wallet.free.through+1 : 0;
  el('resultNext').hidden = true;
  el('resultReward').hidden = true;
  hintSeen = mode === 'story' && resume && !!progress.attempt?.hintSeen;
  markNextSpot = false;
  dialogue('endingLines', []);
  game = mode === 'story' ? resumeStory(resume ? progress.attempt : null) : newMatch(undefined,shotGaugeIdForMode(mode));
  if(mode==='free'||(mode==='gauge'&&itemPreview))game.runItems=newRunItems();
  if(playerBuild){game.arcadeLives=newArcadeLives();game.recruitRun=newRecruitRun();}
  if(mode==='story'&&missionOf(episode)&&!game.missionState)game.missionState={count:0,through:0};
  if (mode==='defense') enableDefense(game,scene.player,practiceDifficulty);
  if (mode==='story' && 'defenseDifficulty' in episode && typeof episode.defenseDifficulty==='string') {
    enableDefense(game,scene.player,episode.defenseDifficulty);
    // Restore the pattern from settled attempts, not from wall-clock time or the practice selection.
    // Default to the current player's own skill only when it counters the current wall.
    if (game.defense.skill===wallProfile(game.defense.wall).counter && game.defense.skill) chooseTechnique(game,game.defense.skill);
  }
  if (mode === 'story') saveProgress(checkpoint(game, hintSeen));
  el('courtMode').textContent = mode === 'story' ? '스토리 · '+episode.objective : mode==='defense' ? '수비벽 연습 · '+difficulties[practiceDifficulty].label+' · 보상 없음' : game.runItems && mode==='gauge' ? '아이템 테스트 · 기록·코인·랭킹 미반영' : elementPreview() ? '원소 이펙트 테스트 · 기록·코인 미반영' : mode==='gauge' ? '슛 게이지 테스트 · 기록·코인 미반영' : '자유 플레이 · 리듬 슛';
  if (mode === 'free') el('resultReward').textContent = '완료 경기 득점당 1코인'+(playerBuild?'':' · 최대 '+FREE_REWARD_CAP+'코인');
  lobby.hidden = true;
  matchBest = 0;
  input = null;
  if (mode!=='gauge') log('court', 'screen');
  preview?.pause();
  home.hidden = true;
  court.hidden = false;
  el('gameOver').hidden = true;
  button.hidden = false;
  status.textContent = shotGaugeFor(game.shotGauge).feedback ? (simplePreview?'공 버튼 누르기 · 초록에서 놓기':'게이지가 초록일 때 놓기 · 밝은 초록은 PERFECT') : game.attempts ? '이전 슛 위치 · 꾹 누르고 목표 띠에서 놓으세요' : readyText;
  updateScore();
  button.focus();
  frame(performance.now());
}

function press(id) {
  if (document.hidden || hiddenAt !== null || court.hidden || runItemDialog.open || exitDialog.open || resultAt || input !== null || !charge(game,performance.now())) return false;
  markNextSpot = false;
  input = id;
  if(simplePreview) button.dataset.pressed='true';
  updateDefense();
  enableAudio();
  if (simplePreview) { startShotCharge(); syncShotControl(); }
  status.textContent = shotGaugeFor(game.shotGauge).feedback ? '공이 올라오는 박자에 놓으세요 · 빨강은 늦어요' : '끝에 닿기 전에 놓으세요 · 목표 중앙은 PERFECT';
  return true;
}
function lift(id) {
  if (input !== id) return;
  input = null;
  delete button.dataset.pressed;
  if(simplePreview) stopShotCharge();
  reflect(release(game,performance.now()));
  syncShotControl();
}
function cancel() {
  if(simplePreview) stopShotCharge();
  input = null;
  delete button.dataset.pressed;
  if (game?.phase === 'hold') {
    cancelCharge(game);
    updateDefense();
    status.textContent = shotGaugeFor(game.shotGauge).feedback ? '다시 누르고 초록에서 놓으세요' : '다시 누르면 준비해요';
  }
  syncShotControl();
}
for (const surface of simplePreview?[button]:[canvas,button]) {
  surface.onpointerdown = e => {
    if (e.button === 0 && press(e.pointerId)) {
      surface.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };
  surface.onpointerup = e => lift(e.pointerId);
  surface.onpointercancel = surface.onlostpointercapture = e => { if (input === e.pointerId) cancel(); };
}
button.onkeydown = e => {
  if (e.key === ' ' || e.key === 'Enter') {
    e.preventDefault();
    if (!e.repeat) press('key');
  }
};
button.onkeyup = e => { if (e.key === ' ' || e.key === 'Enter') lift('key'); };
window.addEventListener('blur',cancel);
document.addEventListener('visibilitychange',() => {
  if (document.hidden) {
    perfMonitor?.pause();
    cancel(); preview?.pause(); creatorController?.pause?.(); pauseAudio();
    if (!court.hidden && game && game.phase !== 'over' && hiddenAt === null && !exitDialog.open) {
      hiddenAt = performance.now();
      cancelAnimationFrame(frameId); frameId = 0;
    }
  } else {
    resumeAudio();
    if (!home.hidden) preview?.resume();
    if (!el('creator').hidden) creatorController?.resume?.();
    if (hiddenAt !== null) {
      const gap = Math.max(0,performance.now()-hiddenAt);
      hiddenAt = null;
      if (!court.hidden && game && game.phase !== 'over') {
        game.since += gap;
        if (Number.isFinite(game.goalAt)) game.goalAt += gap;
        if (resultAt) resultAt += gap;
        if (!frameId) frameId = requestAnimationFrame(frame);
      }
    }
  }
});
function showMenu(locker = false) {
  if(arcadeContinueBusy)return;
  finalizeArcadeEnd();
  delete button.dataset.coinBall;
  restoreRoundPlayer();
  if (playerBuild) locker = false;
  if(runItemDialog.open)runItemDialog.close();
  perfMonitor?.pause();
  renderPerf();
  cancelAnimationFrame(frameId);
  frameId = 0;
  hiddenAt = null;
  cancel();
  resultAt = 0;
  court.hidden = true;
  shopPanel.hidden = true;
  rewardedAd.reset();
  lobby.hidden = locker;
  home.hidden = !locker;
  if (locker) preview?.resume(); else preview?.pause();
  showRecord();
  if (draw && !storyStart.disabled) storyStart.textContent = storyLabel();
  (locker ? el('backLobby') : simplePreview ? simpleStart : storyStart).focus();
  log(locker ? 'locker' : 'home', 'screen');
}
function previewBack() {
  if(recruitBusy||arcadeContinueBusy)return;
  if (!el('gameOver').hidden) {showMenu(false);disarmPreviewBack();return;}
  if (exitDialog.open) return;
  armPreviewBack();
  cancel();
  cancelAnimationFrame(frameId); frameId=0;
  exitPauseAt=performance.now();
  exitDialog.showModal();
  syncShotControl();
}
function resumeAfterExitDialog(){
  if (exitPauseAt===null || court.hidden) return;
  const now=performance.now(), gap=now-exitPauseAt;
  exitPauseAt=null;
  game.since+=gap;
  if (Number.isFinite(game.goalAt)) game.goalAt+=gap;
  if (resultAt) resultAt+=gap;
  syncShotControl(now);
  if (document.hidden) hiddenAt=now;
  else {
    if(runItemDialog.open){
      if(playerBuild){
        const next=el('runItemCards').querySelector('button:not(:disabled)');
        if(next instanceof HTMLButtonElement)next.focus();
      }else itemBack.focus();
    }else button.focus();
    frameId=requestAnimationFrame(frame);
  }
}
function closeExitAndResume(){exitDialog.close();resumeAfterExitDialog();}
exitDialog.onclose=resumeAfterExitDialog;
el('exitContinue').onclick=closeExitAndResume;
el('exitConfirm').onclick=()=>{
  exitPauseAt=null;exitDialog.close();
  showMenu(false);disarmPreviewBack();
};
if (simplePreview) window.addEventListener('popstate',()=>{
  if (!court.hidden) {
    if (exitDialog.open) {armPreviewBack();closeExitAndResume();}
    else previewBack();
  } else closeSettingsLayer(true);
});
el('leave').onclick = () => simplePreview ? previewBack() : showMenu(returnToLocker);
el('backLobby').onclick = () => showMenu(false);
el('openLocker').onclick = el('resultLocker').onclick = () => showMenu(true);
function showRecord() {
  el('homeRecord').textContent = '최고 '+best+'연속';
  if (simplePreview) {
    const history=platformReady?(playerBuild?stored.arcadeScores():stored.runs()):[];
    if(playerBuild){
      el('arcadeHistoryTitle').textContent='리더보드 · 내 기록 TOP 10';
      el('arcadeBest').setAttribute('aria-label','완료한 경기의 최고점수');
    }
    renderArcadeRecords(el('arcadeBest'),el('arcadeHistory'),playerBuild?(history[0]??0):best,history);
  }
  if (playerBuild) { renderWallet(); return; }
  const clearedCount=episodes.filter((entry,index)=>canOpen(index)&&readEpisode(entry.id)?.cleared===true).length;
  el('lobbyRecord').textContent = (clearedCount ? '첫 경기 클리어 · 스토리 '+clearedCount+'/'+episodes.length+' 완료 · ' : '')+'자유 플레이 최고 '+best+'연속';
  renderEpisode();
  renderWallet();
}
showRecord();
renderPerf();

// Sound on/off: remembered, shown on every screen (Toss checklist).
const soundButton = el('sound');
function showSound() {
  soundButton.textContent = isMuted() ? '소리 꺼짐' : '소리 켜짐';
  soundButton.setAttribute('aria-pressed', String(!isMuted()));
  simpleSound.textContent=soundButton.textContent;
  simpleSound.setAttribute('aria-pressed',String(!isMuted()));
}
soundButton.onclick = () => {
  setMuted(!isMuted());
  stored.setSound(!isMuted());
  if (!isMuted()) enableAudio();
  showSound();
};
for (const id of ['leaderboard', 'overLeaderboard']) el(id).onclick = () => openLeaderboard();

// Toss: Safe Area, then the save (native storage, per game-login user) before anything reads it.
async function startPlatform() {
  watchSafeArea();
  const store = nativeStore();
  const hash = store ? await userKey() : null;
  if(playerBuild)el('arcadeHomeAccount').textContent=hash?'토스 계정 · 로그인됨':'게스트';
  const healthy = !store || await loadStorage(store, hash);
  adAccountReady = !!store && !!hash && healthy;
  platformReady = true;
  wallet = healthy ? decodeWallet(stored.walletRaw()) : null;
  walletNotice = wallet ? '' : '장부 확인 불가';
  if (wallet) {
    const reconciled=reconcileStory(wallet, storyGrants(readEpisode));
    const next=grantSignupCoins(reconciled,playerBuild&&!!hash&&healthy);
    if(next!==reconciled&&stored.setWallet(next)){
      const saved=await flush();
      if(saved){wallet=next;signupGranted=true;}
      else{stored.setWallet(wallet);walletNotice='가입 보상 저장 확인 실패';}
    }else if(next===reconciled)commitWallet(reconciled);
  }
  if (!playerBuild) {
    const selected = episodes.findIndex(entry => entry.id === stored.storyEpisode());
    chooseEpisode(canOpen(selected) ? selected : 0, false);
  }
  best = stored.best();
  showRecord();
  setMuted(!stored.sound());
  vibration=stored.vibration();showVibration();
  showSound();
  for (const id of ['leaderboard', 'overLeaderboard']) el(id).hidden = !leaderboardReady();
  log('home', 'screen');
}
const platform = startPlatform().catch(() => {});
if(playerBuild)retry.textContent='홈으로';
retry.onclick = () => {
  if(playerBuild){if(arcadeContinueBusy)return;showMenu(false);disarmPreviewBack();}
  else startGame(mode);
};
function loadingPlayer() {
  if (perfMonitor) selectionStart = performance.now();
  // Invalidate an older render while the newly chosen outfit is still loading.
  draw = null;
  scene = {...baseScene};
  for (const btn of [play, storyStart, freeStart, defenseStart]) btn.disabled = true;
  storyStart.textContent = '선수 불러오는 중';
  if(simplePreview){simpleStart.disabled=true;simpleStart.textContent='플레이';}
}
function playerFailed(retryChoice) {
  if (!playerBuild) for (const btn of [play, storyStart, freeStart, defenseStart]) {
    btn.disabled = false;
    btn.onclick = retryChoice;
    btn.textContent = '선수 다시 불러오기';
  }
  if(simplePreview){simpleStart.disabled=false;simpleStart.textContent='다시 불러오기';simpleStart.onclick=retryChoice;}
}
// A slower atlas download must never replace the player's most recent choice.
async function selectPlayer(player, retryChoice) {
  if (!player) { // the outfit could not be built
    scene = {...baseScene};
    playerFailed(retryChoice);
    return false;
  }
  const selected = {...baseScene, player};
  scene = selected;
  if (!playerBuild) {
    play.disabled = true;
    play.textContent = '선수 불러오는 중';
  }
  let ready = false;
  try {
    const render = await createRenderer(canvas,selected,rules,simplePreview);
    if (scene !== selected) return false;
    draw = render;
    if (perfMonitor) {
      const now=performance.now();
      perfMonitor.ready(now-perfStart);
      perfMonitor.selected(now-selectionStart);
      renderPerf();
    }
    if (!playerBuild) {
      play.textContent = '게임 시작';
      play.onclick = () => { returnToLocker = true; startGame('free'); };
      storyStart.textContent = storyLabel();
      freeStart.textContent = itemPreview ? '아이템 테스트' : goalFXPreview ? '원소 이펙트 테스트' : gaugePreview ? '슛 게이지 테스트' : '자유 플레이';
      defenseStart.textContent='수비벽 연습 · 테스트';
      defenseStart.onclick=()=>{returnToLocker=false;startGame('defense');};
      defenseStart.disabled=false;
      storyStart.onclick = () => { returnToLocker = false; startGame('story', true); };
      freeStart.onclick = () => { returnToLocker = false; startGame(gaugePreview?'gauge':'free'); };
      storyStart.disabled = freeStart.disabled = false;
    }
    if(simplePreview){
      simpleStart.textContent='플레이';simpleStart.disabled=false;
      simpleStart.onclick=()=>{armPreviewBack();returnToLocker=false;startGame('free');};
    }
    ready = true;
  } catch {
    if (scene !== selected) return false;
    playerFailed(retryChoice);
  }
  if (!playerBuild) play.disabled = false;
  return ready;
}

play.disabled = true;
play.textContent = '선수 목록 불러오는 중';
/** @type {ReturnType<typeof import('./preview.js').createPreview>|undefined} */
let preview;
const query = params;
const lockerLink = !simplePreview && (['player','costume','rig','recipe'].some(key => query.has(key)) || location.hash === '#fitReview');
if (simplePreview) {
  query.delete('recipe');query.delete('rig');query.delete('skin');
  query.set('player','saemi');query.set('costume','tank-dolphin');
  el('resultLocker').hidden=true;
}
home.hidden = !lockerLink;
lobby.hidden = lockerLink;
async function bootDeveloper() {
  const [{createPreview}, {setupDeveloperCustom}, {setupHome}, roster, portraits] = await Promise.all([
    import('./preview.js'), import('./dev-setup.js'), import('./home.js'),
    loadRoster(), loadPortraits(), platform
  ]);
  preview = createPreview(el('preview'), baseScene.ball);
  if (!lockerLink || document.hidden) preview.pause();
  if (query.get('rig') === '1') {
    const {enableMannequinReview} = await import('./mannequin.js');
    enableMannequinReview(document.querySelector('main header'), () => {
      if (!home.hidden) preview?.resume();
    });
  }
  if (!query.has('player') && !stored.player() && roster.has('saemi')) {
    query.set('player','saemi');
    if (!query.has('costume')) query.set('costume','tank-dolphin');
  }
  const tools = setupDeveloperCustom({roster,ballStyle: baseScene.ball,query,preview,el,home,onCreator: controller => {creatorController = controller;}});
  addMannequinTrials(roster);
  // Creator recipes and all old roster choices are resolved before optional editions.
  addOwnedEditions(roster,wallet);
  shopRoster = roster;
  openShop.disabled = false;
  setupHome({roster, portraits, preview, stageName:el('stageName'), stageOutfit:el('stageOutfit'), stageStats:el('stageStats'), cardsBox:el('roster'), costumesBox:el('costumes'),
    costumeName:el('costumeName'), query, onLoading: loadingPlayer, onChoose:(player, retryChoice, outfit) => { tools(player?.id, outfit); return selectPlayer(player, retryChoice); }});
}

async function bootArcadePlayer(requested=null,costume=null) {
  if(arcadeLoading)return false;
  arcadeLoading=true;
  const retryArcade = () => bootArcadePlayer(requested,costume);
  loadingPlayer();
  try {
    await platform;
    if(requested&&!arcadeCanSelect(wallet,requested))return false;
    const id=arcadeChoice(wallet,requested??stored.arcadePlayer());
    if(!id)return false;
    const player=await loadArcadeRosterPlayer(id,stored.courtTone('saemi'),costume??stored.costume(id));
    return await selectPlayer(player,retryArcade);
  } catch {
    playerFailed(retryArcade);
    return false;
  } finally {
    arcadeLoading=false;
  }
}

function promptZodiacStarter(){
  const dialog=el('zodiacStarterDialog'),form=el('zodiacStarterForm'),choices=el('zodiacStarterChoices');
  const confirm=el('zodiacStarterConfirm'),status=el('zodiacStarterStatus');
  let picked=null,busy=false;
  const buttons=zodiacChoices.map(({id,label})=>{
    const b=document.createElement('button');b.type='button';b.textContent=label;
    b.setAttribute('aria-pressed','false');
    b.onclick=()=>{
      if(busy)return;
      picked=id;confirm.disabled=false;
      status.textContent=label+' 선택 · 처음 한 번만 정해요.';
      for(const other of buttons)other.setAttribute('aria-pressed',String(other===b));
    };
    return b;
  });
  choices.replaceChildren(...buttons);
  dialog.oncancel=event=>event.preventDefault();
  form.onsubmit=async event=>{
    event.preventDefault();
    if(busy||!picked)return;
    const previous=decodeWallet(stored.walletRaw());
    const next=chooseZodiacStarter(previous,picked);
    if(next===previous){
      if(arcadeChoice(previous,null)){
        wallet=previous;dialog.close();renderWallet();await bootArcadePlayer();
      }else status.textContent='저장 데이터를 불러오지 못했어요. 새로고침해 주세요.';
      return;
    }
    busy=true;confirm.disabled=true;for(const b of buttons)b.disabled=true;
    status.textContent='첫 선수를 저장하는 중…';
    const written=stored.setWallet(next);
    if(!written||!await flush()){
      if(written)stored.setWallet(previous);
      busy=false;confirm.disabled=false;for(const b of buttons)b.disabled=false;
      status.textContent='저장하지 못했어요. 다시 시도해 주세요.';return;
    }
    wallet=next;
    dialog.close();
    renderWallet();
    await bootArcadePlayer(picked);
  };
  dialog.showModal();
}
async function startArcadeProfile(){
  await platform;
  if(arcadeChoice(wallet,null))return bootArcadePlayer();
  if(canChooseZodiac(wallet)){promptZodiacStarter();return;}
  playerFailed(()=>location.reload());
}

if (playerBuild) void startArcadeProfile();
else void bootDeveloper().catch(() => playerFailed(() => location.reload()));

