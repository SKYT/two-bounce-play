// Each episode resumes only at a settled shooting position.
import {newMatch} from './match.js';
import {episode} from './episodes/first-hoop.js';
import {rules} from './defaults.js';

export function storyProgress(data, targetGoals = episode.targetGoals, mission = null) {
  const cleared = data?.cleared === true;
  const attempt = data?.attempt;
  if (!attempt || !Number.isInteger(attempt.misses) || attempt.misses < 0 || attempt.misses >= rules.misses)
    return {cleared, attempt: null};
  const goals = attempt.goals ?? 0;
  if (!Number.isSafeInteger(goals) || goals < 0 || (!mission && goals >= targetGoals))
    return {cleared, attempt: null};
  const {x,y} = attempt.spot ?? {};
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 16 || x > 384 || y < 52 || y > 478)
    return {cleared, attempt: null};
  const state=attempt.missionState;
  if(mission && (!state || !Number.isSafeInteger(state.count)||state.count<0||state.count>goals||state.count>=mission.target||state.through!==goals+attempt.misses||state.through>=mission.maxAttempts))return {cleared,attempt:null};
  return {cleared, attempt: {misses: attempt.misses, goals, ...(mission?{missionState:{count:state.count,through:state.through}}:{}), hintSeen: attempt.hintSeen === true || (attempt.hintSeen === undefined && attempt.misses > 0), spot: {x,y}}};
}

export function resumeStory(attempt) {
  const game = newMatch(attempt?.spot);
  game.goals = attempt?.goals ?? 0;
  game.misses = attempt?.misses ?? 0;
  game.attempts = game.goals + game.misses;
  if(attempt?.missionState) Object.assign(game,{missionState:{...attempt.missionState}});
  return game;
}

export function checkpoint(game, hintSeen = false) {
  return {spot: {...game.spot}, goals: game.goals, misses: game.misses, hintSeen, ...(game.missionState?{missionState:{...game.missionState}}:{})};
}
