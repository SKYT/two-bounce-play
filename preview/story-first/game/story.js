// Episode one resumes only at a settled shooting position.
import {newMatch} from './match.js?v=4c20393';
import {rules} from './defaults.js?v=4c20393';

export function storyProgress(data) {
  const cleared = data?.cleared === true;
  const attempt = data?.attempt;
  if (!attempt || !Number.isInteger(attempt.misses) || attempt.misses < 0 || attempt.misses >= rules.misses)
    return {cleared, attempt: null};
  const {x,y} = attempt.spot ?? {};
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 16 || x > 384 || y < 52 || y > 478)
    return {cleared, attempt: null};
  return {cleared, attempt: {misses: attempt.misses, spot: {x,y}}};
}

export function resumeStory(attempt) {
  const game = newMatch(attempt?.spot);
  game.attempts = game.misses = attempt?.misses ?? 0;
  return game;
}

export function checkpoint(game) {
  return {spot: {...game.spot}, misses: game.misses};
}
