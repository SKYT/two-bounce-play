import {episode} from './episodes/first-hoop.js?v=f3b4fd7';
import {asset} from './version.js?v=f3b4fd7';
import {storyProgress, resumeStory, checkpoint} from './story.js?v=f3b4fd7';
import {enableMannequinReview} from './mannequin.js?v=f3b4fd7';
import {scene as baseScene, rules} from './defaults.js?v=f3b4fd7';
import {loadRoster, loadPortraits, addCustomPlayers, addMannequinTrials} from './players.js?v=f3b4fd7';
import {formsOf, defaultRecipe, validRecipe, recipeData, decodeRecipe, encodeRecipe, migrateRecipe, MAX_CUSTOM} from './custom.js?v=f3b4fd7';
import {setupCreator} from './creator.js?v=f3b4fd7';
import {setupHome} from './home.js?v=f3b4fd7';
import {stored, loadStorage, flush} from './storage.js?v=f3b4fd7';
import {createPreview} from './preview.js?v=f3b4fd7';
import {createRenderer} from './render.js?v=f3b4fd7';
import {newMatch, charge, cancelCharge, release, advance} from './match.js?v=f3b4fd7';
import {enableAudio, tone, swish, setMuted, isMuted, pauseAudio, resumeAudio} from './audio.js?v=f3b4fd7';
import {nativeStore, userKey, watchSafeArea, leaderboardReady, submitScore, openLeaderboard, log} from './toss.js?v=f3b4fd7';

const el = id => document.getElementById(id);
const home = el('home'), court = el('court'), canvas = el('view'), button = el('shoot');
const status = el('status'), retry = el('retry');
const play = /** @type {HTMLButtonElement} */ (el('play'));
const lobby = el('lobby');
const storyStart = /** @type {HTMLButtonElement} */ (el('storyStart'));
const freeStart = /** @type {HTMLButtonElement} */ (el('freeStart'));
let mode = 'free', returnToLocker = false, resultAt = 0;
let hintSeen = false, markNextSpot = false;
let progress = storyProgress(null);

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
el('episodeTitle').textContent = episode.title;
el('episodeChapter').textContent = episode.chapter;
el('episodeCover').setAttribute('src', asset(episode.cover, import.meta.url).href);
el('episodeObjective').textContent = rules.misses+'번 실패하기 전에 '+episode.targetGoals+'골을 넣으세요.';
dialogue('openingLines', episode.opening);

function saveProgress(attempt, cleared = progress.cleared) {
  progress = {cleared, attempt};
  stored.setStory(progress);
  // A settled story checkpoint must reach native storage without waiting for the debounce.
  void flush();
}
function storyLabel() {
  if (progress.attempt) return '스토리 이어하기';
  return progress.cleared ? '첫 경기 다시 하기' : '첫 경기 시작';
}
const readyText = '자유투 라인 · 꾹 누르고 목표 띠에서 놓으세요';
let best = 0, matchBest = 0;   // best is read once the save is loaded (startPlatform)
let game, draw, frameId, input = null;
let scene = baseScene;

function updateScore() {
  el('score').textContent = game.goals+' / '+game.attempts+' 슛';
  el('missCount').textContent = '실패 '+game.misses+' / '+rules.misses;
  el('records').textContent = mode === 'story' ? '목표 '+episode.targetGoals+'골' : '현재 '+game.streak+'연속 · 최고 '+best+'연속';
}

function reflect(event) {
  if (!event) return;
  if (event === 'firstBounce') {
    tone(155,.13); navigator.vibrate?.(10);
    if (mode === 'story') status.textContent = '첫 번째 바운드 · 공이 한 번 더 튑니다';
    return;
  }
  if (event === 'over') {
    if (mode === 'story') saveProgress(null);
    finishGame(false);
    if (mode === 'free') submitScore(matchBest);
    log('game_over', 'event', {attempts: game.attempts, goals: game.goals, streak: matchBest, player: scene.player?.id ?? ''});
  }
  if (event === 'fumble') { input = null; tone(180,.1); }
  if (event === 'release') tone(400,.07);
  if (event === 'miss') tone(310,.13);
  if (event === 'secondBounce' || event === 'freeThrow') { tone(125,.12); navigator.vibrate?.(10); }
  if (event === 'perfect' || event === 'goal') {
    if (event === 'perfect') swish(); else tone(740,.13);
    navigator.vibrate?.([30,45,30]);
    matchBest = Math.max(matchBest, game.streak);
    if (mode === 'free' && game.streak > best) {
      best = game.streak;
      stored.setBest(best);
    }
  }
  const messages = {release:'슛', fumble:'타이밍 놓침 · 공을 놓쳤어요', miss:'림 · 다음 바운드를 보세요',
    perfect:'PERFECT · 다음 바운드를 보세요', goal:'득점 · 다음 바운드를 보세요',
    secondBounce:'두 번째 바운드 · 이 자리에서 다음 슛', freeThrow:'범위 이탈 · 자유투 라인에서 다시 시작',
    ready:'다시 준비 · 목표 띠에서 놓으세요', over:'누적 3회 실패로 경기가 끝났어요.'};
  status.textContent = messages[event];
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
      if (game.goals >= episode.targetGoals) {
        saveProgress(null, true);
        resultAt = performance.now() + 750;
        button.hidden = true;
        status.textContent = '두 번째 바운드 · 첫 경기 목표 달성!';
      } else saveProgress(checkpoint(game, hintSeen));
    }
  }
  updateScore();
}

function finishGame(won) {
  input = null;
  button.hidden = true;
  el('resultTitle').textContent = mode === 'story' ? (won ? episode.successTitle : episode.failureTitle) : '게임 오버';
  el('result').textContent = game.attempts+'번 슛 · '+game.goals+'골';
  dialogue('endingLines', mode === 'story' && won ? episode.ending : []);
  el('overLeaderboard').hidden = mode === 'story' || !leaderboardReady();
  el('gameOver').hidden = false;
  retry.focus();
}

function frame(now) {
  if (resultAt && now >= resultAt) {
    resultAt = 0;
    game.phase = 'over';
    finishGame(true);
    return;
  }
  if (!resultAt) reflect(advance(game,now,scene.player.releaseMs));
  draw(game,now,markNextSpot);
  if (game.phase !== 'over') frameId = requestAnimationFrame(frame);
}

function startGame(nextMode = mode, resume = false) {
  if (!draw) return;
  cancelAnimationFrame(frameId);
  mode = nextMode;
  resultAt = 0;
  hintSeen = mode === 'story' && resume && !!progress.attempt?.hintSeen;
  markNextSpot = false;
  dialogue('endingLines', []);
  game = mode === 'story' ? resumeStory(resume ? progress.attempt : null) : newMatch();
  if (mode === 'story') saveProgress(checkpoint(game, hintSeen));
  el('courtMode').textContent = mode === 'story' ? '스토리 · '+episode.objective : '자유 플레이';
  lobby.hidden = true;
  matchBest = 0;
  input = null;
  log('court', 'screen');
  preview.pause();
  home.hidden = true;
  court.hidden = false;
  el('gameOver').hidden = true;
  button.hidden = false;
  status.textContent = game.attempts ? '이전 슛 위치 · 꾹 누르고 목표 띠에서 놓으세요' : readyText;
  updateScore();
  button.focus();
  frame(performance.now());
}

function press(id) {
  if (court.hidden || resultAt || input !== null || !charge(game,performance.now())) return false;
  markNextSpot = false;
  input = id;
  enableAudio();
  status.textContent = '끝에 닿기 전에 놓으세요 · 목표 중앙은 PERFECT';
  return true;
}
function lift(id) {
  if (input !== id) return;
  input = null;
  reflect(release(game,performance.now()));
}
function cancel() {
  input = null;
  if (game?.phase === 'hold') {
    cancelCharge(game);
    status.textContent = '다시 누르면 준비해요';
  }
}
for (const surface of [canvas,button]) {
  surface.onpointerdown = e => {
    if (e.button === 0 && press(e.pointerId)) {
      surface.setPointerCapture(e.pointerId);
      e.preventDefault();
    }
  };
  surface.onpointerup = e => lift(e.pointerId);
  surface.onpointercancel = e => { if (input === e.pointerId) cancel(); };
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
  if (document.hidden) { cancel(); preview.pause(); pauseAudio(); }
  else { resumeAudio(); if (!home.hidden) preview.resume(); }
});
function showMenu(locker = false) {
  cancelAnimationFrame(frameId);
  cancel();
  resultAt = 0;
  court.hidden = true;
  lobby.hidden = locker;
  home.hidden = !locker;
  if (locker) preview.resume(); else preview.pause();
  showRecord();
  if (draw && !storyStart.disabled) storyStart.textContent = storyLabel();
  (locker ? el('backLobby') : storyStart).focus();
  log(locker ? 'locker' : 'home', 'screen');
}
el('leave').onclick = () => showMenu(returnToLocker);
el('backLobby').onclick = () => showMenu(false);
el('openLocker').onclick = el('resultLocker').onclick = () => showMenu(true);
function showRecord() {
  el('homeRecord').textContent = '최고 '+best+'연속';
  el('lobbyRecord').textContent = progress.cleared ? '첫 경기 클리어 · 자유 플레이 최고 '+best+'연속' : '자유 플레이 최고 '+best+'연속';
}
showRecord();

// Sound on/off: remembered, shown on every screen (Toss checklist).
const soundButton = el('sound');
function showSound() {
  soundButton.textContent = isMuted() ? '소리 꺼짐' : '소리 켜짐';
  soundButton.setAttribute('aria-pressed', String(!isMuted()));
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
  if (store) await loadStorage(store, await userKey());
  progress = storyProgress(stored.story());
  best = stored.best();
  showRecord();
  setMuted(!stored.sound());
  showSound();
  for (const id of ['leaderboard', 'overLeaderboard']) el(id).hidden = !leaderboardReady();
  log('home', 'screen');
}
const platform = startPlatform().catch(() => {});
retry.onclick = () => startGame(mode);
function loadingPlayer() {
  // Invalidate an older render while the newly chosen outfit is still loading.
  draw = null;
  scene = {...baseScene};
  for (const btn of [play, storyStart, freeStart]) btn.disabled = true;
  storyStart.textContent = '선수 불러오는 중';
}
function playerFailed(retryChoice) {
  for (const btn of [play, storyStart, freeStart]) {
    btn.disabled = false;
    btn.onclick = retryChoice;
    btn.textContent = '선수 다시 불러오기';
  }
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
  play.disabled = true;
  play.textContent = '선수 불러오는 중';
  let ready = false;
  try {
    const render = await createRenderer(canvas,selected,rules);
    if (scene !== selected) return false;
    draw = render;
    play.textContent = '게임 시작';
    play.onclick = () => { returnToLocker = true; startGame('free'); };
    storyStart.textContent = storyLabel();
    freeStart.textContent = '자유 플레이';
    storyStart.onclick = () => { returnToLocker = false; startGame('story', true); };
    freeStart.onclick = () => { returnToLocker = false; startGame('free'); };
    storyStart.disabled = freeStart.disabled = false;
    ready = true;
  } catch {
    if (scene !== selected) return false;
    playerFailed(retryChoice);
  }
  play.disabled = false;
  return ready;
}

play.disabled = true;
play.textContent = '선수 목록 불러오는 중';
const preview = createPreview(el('preview'), baseScene.ball);
const query = new URLSearchParams(location.search);
const lockerLink = ['player','costume','rig','recipe'].some(key => query.has(key)) || location.hash === '#fitReview';
home.hidden = !lockerLink;
lobby.hidden = lockerLink;
if (!lockerLink) preview.pause();
if (query.get('rig') === '1') enableMannequinReview(document.querySelector('main header'), () => {
  if (!home.hidden) preview.resume();
});

// "My players": saved creator recipes join the roster; a selected one gets edit / share / delete.
function setupCustom(roster) {
  const forms = formsOf(roster);
  const originalRecipes=stored.customs();
  const all = originalRecipes.map(migrateRecipe);
  if(all.some((r,i)=>r!==originalRecipes[i])) stored.setCustoms(all);   // old recipes are moved once
  const saved = all.filter(r => validRecipe(r, forms));
  addCustomPlayers(roster, saved.map(r => [r.id, recipeData(r, forms)]));
  const creatorSection = el('creator');
  const creator = setupCreator({roster, ballStyle: baseScene.ball,
    els: {stage: el('creatorPreview'), fitting: el('skinFitting'), fittingCanvas: /** @type {HTMLCanvasElement} */ (el('skinFittingCanvas')), fields: el('creatorFields'), name: el('creatorName'), stats: el('creatorStats'),
      nameInput: el('creatorNameInput'), random: el('creatorRandom'), cancel: el('creatorCancel'), save: el('creatorSave'),
      note: el('creatorNote'), title: el('creatorTitle')},
    onDone: id => location.assign(location.pathname + '?player=' + encodeURIComponent(id)),
    onClose: () => { creatorSection.hidden = true; home.hidden = false; preview.resume(); el('newPlayer').focus(); }});
  const openCreator = recipe => {
    if (!creator.open(recipe)) return;
    home.hidden = true; creatorSection.hidden = false; preview.pause();
    log('creator', 'screen');
    el('creatorNameInput').focus();
  };
  const newPlayer = /** @type {HTMLButtonElement} */ (el('newPlayer'));
  newPlayer.disabled = !forms.size || saved.length >= MAX_CUSTOM;
  newPlayer.textContent = saved.length >= MAX_CUSTOM ? `내 선수 ${MAX_CUSTOM}명이 가득 찼어요` : '새 선수 만들기';
  newPlayer.onclick = () => openCreator(null);
  let armed = null;
  const tools = (id, outfit) => {
    const original = saved.find(r => r.id === id);
    const recipe = original && outfit ? {...original, top: outfit.top, bottom: outfit.bottom} : original;
    el('customTools').hidden = !recipe;
    el('customNote').textContent = '';
    const base = roster.get(id), skinButton = el('skinCustomize');
    skinButton.hidden = !base?.composed?.accessoryMask || base.mannequin || !!recipe;
    skinButton.onclick = () => {
      const entry = forms.get(base.composed.id);
      const start = defaultRecipe(entry, base.name);
      const court=base.courtWardrobe && entry.form.faceData && entry.form.skin?.court?.wardrobe;
      const top= court ? (court.top[outfit?.top] ? outfit.top : Object.keys(court.top)[0]) : (entry.form.tops[outfit?.top] ? outfit.top : start.top);
      const bottom= court ? (court.bottom[outfit?.bottom] ? outfit.bottom : Object.keys(court.bottom)[0]) : (entry.form.bottoms[outfit?.bottom] ? outfit.bottom : start.bottom);
      openCreator({...start, head: base.head, top, bottom, ...(court?{kit:'court'}:{}), rhythm: base.id, skinTone: base.composed.skin ? (court?'peach':'gray') : undefined});
    };
    if (!recipe) return;
    el('editPlayer').onclick = () => openCreator(recipe);
    el('sharePlayer').onclick = async () => {
      const link = location.origin + location.pathname + '?recipe=' + encodeRecipe(recipe);
      try { await navigator.clipboard.writeText(link); el('customNote').textContent = '링크를 복사했어요'; }
      catch { el('customNote').textContent = link; }
    };
    const remove = el('deletePlayer');
    remove.textContent = '삭제';
    remove.onclick = () => {
      if (armed !== id) { armed = id; remove.textContent = '한 번 더 누르면 삭제'; return; }
      stored.setCustoms(stored.customs().filter(r => r.id !== id));
      location.assign(location.pathname);
    };
  };
  // a shared link opens the creator with that player (saved only if the visitor presses 저장)
  const shared = query.get('recipe') && decodeRecipe(query.get('recipe'));
  if (shared) setTimeout(() => openCreator(shared), 0);
  return tools;
}

Promise.all([loadRoster(), loadPortraits(), platform]).then(([roster, portraits]) => {
  if (!query.has('player') && !stored.player() && roster.has('saemi')) {
    query.set('player','saemi');
    if (!query.has('costume')) query.set('costume','tank-dolphin');
  }
  const tools = setupCustom(roster);
  addMannequinTrials(roster);
  setupHome({roster, portraits, preview, stageName:el('stageName'), stageOutfit:el('stageOutfit'), stageStats:el('stageStats'), cardsBox:el('roster'), costumesBox:el('costumes'),
    costumeName:el('costumeName'), query, onLoading: loadingPlayer, onChoose:(player, retryChoice, outfit) => { tools(player?.id, outfit); return selectPlayer(player, retryChoice); }});
}).catch(() => {
    playerFailed(() => location.reload());
  });
