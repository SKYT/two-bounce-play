import {rules} from './defaults.js';
import {gaugeDuration, gaugeRelease, gaugeTiming, shotDetachMs} from './shot-gauge.js?v=bd8cc27';
import {defendShot, defenseBand, nextWall, WALL_CONTACT} from './defense.js';

const freeThrow = {x:200,y:330};
const basket = {x:200,y:105};
const distance = p => Math.hypot(p.x-basket.x,p.y-basket.y);

function targetBand(spot) {
  const center = Math.min(.84,.25+distance(spot)/600);
  return {center, low:center-rules.targetWidth/2, high:center+rules.targetWidth/2};
}

export function newMatch(spot = freeThrow, gaugePreview = false) {
  return {phase:'ready', since:0, spot:{...spot}, band:targetBand(spot), goalAt:-Infinity, gaugePreview,
    shot:null, attempts:0, goals:0, misses:0, streak:0, firstBounce:false};
}

export function charge(game, now) {
  if (game.phase !== 'ready') return false;
  game.phase = 'hold';
  game.since = now;
  return true;
}

export function cancelCharge(game) {
  if (game.phase === 'hold') game.phase = 'ready';
}

function fumble(game, now) {
  game.phase = 'fumble';
  game.since = now;
  game.attempts++;
  game.misses++;
  game.streak = 0;
  return 'fumble';
}

export function release(game, now, random = Math.random) {
  if (game.phase !== 'hold') return;
  const held = now-game.since;
  if (held >= (game.gaugePreview ? gaugeDuration(game.goals) : rules.chargeMs)) return fumble(game,now);
  const preview = game.gaugePreview ? gaugeRelease(held,game.goals) : null;
  const power = preview?.power ?? Math.max(0,held/rules.chargeMs);
  const error = power-(preview ? .88 : game.band.center);
  const timed = preview?.timed ?? (power >= game.band.low && power <= game.band.high);
  const perfect = preview?.perfect ?? (timed && Math.abs(error)<=rules.targetWidth/8);
  const effective=defenseBand(game.band,game.defense,rules.targetWidth);
  const defense = game.defense ? defendShot(game.defense,power>=effective.low && power<=effective.high) : null;
  const hit = timed && !defense?.blocked;
  const angle = hit ? Math.PI*(.10+random()*.80) : Math.PI*(error<0 ? .28 : .72)+(random()-.5)*1.4;
  const range = hit ? 48+random()*55 : 110+Math.abs(error)*380;
  game.shot = {hit, perfect:hit && perfect,
    contact:basket.x+(hit ? 0 : error<0 ? -14 : 14),
    end:{x:basket.x+Math.cos(angle)*range,y:basket.y+Math.sin(angle)*range}};
  if (preview) game.shot.gaugeTiming = gaugeTiming(power);
  if (defense) {
    game.shot.defense = defense;
    if (defense.blocked) {
      // Rebound from the wall, never from the rim. Side and distance vary with the input RNG.
      game.shot.contact = basket.x;
      const x = game.spot.x+(basket.x-game.spot.x)*WALL_CONTACT;
      const y = game.spot.y+(basket.y-game.spot.y)*WALL_CONTACT;
      game.shot.end = {x:x+(random()<.5?-1:1)*(50+random()*80),y:y+45+random()*65};
    }
  }
  game.attempts++;
  game.firstBounce = false;
  game.phase = 'flight';
  game.since = now;
  return 'release';
}

export function advance(game, now, releaseMs) {
  const elapsed = now-game.since;
  if (game.phase === 'hold' && elapsed >= (game.gaugePreview ? gaugeDuration(game.goals) : rules.chargeMs)) return fumble(game,now);
  if (game.phase === 'flight' && elapsed >= shotDetachMs(releaseMs,game.gaugePreview)+rules.flightMs*(game.shot.defense?.blocked?WALL_CONTACT:1)) {
    game.phase = 'bounce';
    game.since = now;
    if (game.shot.hit) {
      game.goals++;
      game.streak++;
      game.goalAt = now;
      return game.shot.perfect ? 'perfect' : 'goal';
    }
    game.misses++;
    game.streak = 0;
    return game.shot.defense?.blocked ? 'blocked' : 'miss';
  }
  let event;
  if (game.phase === 'bounce') {
    const duration = game.shot.hit ? rules.madeBounceMs : rules.missBounceMs;
    if (elapsed < duration) {
      if (!game.firstBounce && elapsed >= duration*.56) {
        game.firstBounce = true;
        return 'firstBounce';
      }
      return;
    }
    const p = game.shot.end;
    const outside = p.x<16 || p.x>384 || p.y<52 || p.y>478 || distance(p)>320;
    game.spot = outside ? {...freeThrow} : {...p};
    event = outside ? 'freeThrow' : 'secondBounce';
  } else if (game.phase === 'fumble' && elapsed >= rules.recoveryMs) {
    event = 'ready';
  } else return;
  game.phase = game.misses >= rules.misses ? 'over' : 'ready';
  game.band = targetBand(game.spot);
  nextWall(game);
  game.since = now;
  return game.phase === 'over' ? 'over' : event;
}
