import {BALANCE} from './balance.js';
import {isArcadeItemMilestone} from './run-items.js';
export const COIN_BALL_COLOR={fill:'#269eac',seam:'#193943',highlight:'#adfbff'};
export const canEquipCoinBall=(at,goals)=>at==null&&isArcadeItemMilestone(goals);
export function coinBallBonus(goals,at){
  return isArcadeItemMilestone(at)&&Number.isSafeInteger(goals)&&goals>at?goals-at:0;
}
export function coinRunReward(goals,at=null){
  if(!Number.isSafeInteger(goals)||goals<0)return 0;
  return goals*BALANCE.free.coinsPerGoal+coinBallBonus(goals,at);
}
