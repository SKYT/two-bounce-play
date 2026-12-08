import {BALANCE} from '../balance.js';
import {episode as first} from './first-hoop.js';
import {episode as second} from './two-hoops.js';
import {episode as third} from './defense-intro.js';
import {fourth,fifth,sixth} from './advanced.js';

// Stable IDs and fixed initial reward grants. Changing text never changes save keys.
// Reward grants are entitlements, not a spendable balance. The wallet will consume
// each grant ID once. Do not change a shipped grant's amount.
export const episodes = [
  {id:'first-hoop', label:'첫 경기', rewardCoins:BALANCE.firstClear['first-hoop'], content:first},
  {id:'two-hoops', label:'두 번째 경기', rewardCoins:BALANCE.firstClear['two-hoops'], content:second},
  {id:'defense-intro', label:'세 번째 경기', rewardCoins:BALANCE.firstClear['defense-intro'], content:third},
  {id:'streak-lesson',label:'네 번째 경기',rewardCoins:BALANCE.firstClear['streak-lesson'],content:fourth},
  {id:'perfect-lesson',label:'다섯 번째 경기',rewardCoins:BALANCE.firstClear['perfect-lesson'],content:fifth},
  {id:'rooftop-challenge',label:'여섯 번째 경기',rewardCoins:BALANCE.firstClear['rooftop-challenge'],content:sixth}
];

export function episodeUnlocked(index, readProgress) {
  return Number.isInteger(index) && index >= 0 && index < episodes.length &&
    episodes.slice(0,index).every(entry => readProgress(entry.id)?.cleared === true);
}

export function storyGrants(readProgress) {
  return episodes.filter((entry,index) => episodeUnlocked(index,readProgress) && readProgress(entry.id)?.cleared === true)
    .map(entry => ({id:'story:first-clear:'+entry.id, coins:entry.rewardCoins}));
}
