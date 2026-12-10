// A ball is a full attempt. Spending one does not reset the pickup allowance.
export const ARCADE_EXTRA_BALLS=2;
export const newArcadeLives=()=>({balls:1,earned:0});
export const canAddArcadeBall=lives=>!!lives&&lives.earned<ARCADE_EXTRA_BALLS;
export function addArcadeBall(lives){
  if(!canAddArcadeBall(lives))return false;
  lives.earned++;lives.balls++;
  return true;
}
export function loseArcadeBall(lives){
  if(!lives||lives.balls<=0)return 0;
  return --lives.balls;
}
