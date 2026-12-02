// Episode one resumes only at a settled shooting position.
import {newMatch} from './match.js?v=a00226b';
import {episode} from './episodes/first-hoop.js?v=a00226b';
import {rules} from './defaults.js?v=a00226b';

export function storyProgress(data) {
  const cleared = data?.cleared === true;
  const attempt = data?.attempt;
  if (!attempt || !Number.isInteger(attempt.misses) || attempt.misses < 0 || attempt.misses >= rules.misses)
    return {cleared, attempt: null};
  const goals = attempt.goals ?? 0;
  if (!Number.isInteger(goals) || goals < 0 || goals >= episode.targetGoals)
    return {cleared, attempt: null};
  const {x,y} = attempt.spot ?? {};
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 16 || x > 384 || y < 52 || y > 478)
    return {cleared, attempt: null};
  return {cleared, attempt: {misses: attempt.misses, goals, hintSeen: attempt.hintSeen === true || (attempt.hintSeen === undefined && attempt.misses > 0), spot: {x,y}}};
}

export function resumeStory(attempt) {
  const game = newMatch(attempt?.spot);
  game.goals = attempt?.goals ?? 0;
  game.misses = attempt?.misses ?? 0;
  game.attempts = game.goals + game.misses;
  return game;
}

export function checkpoint(game, hintSeen = false) {
  return {spot: {...game.spot}, goals: game.goals, misses: game.misses, hintSeen};
}
