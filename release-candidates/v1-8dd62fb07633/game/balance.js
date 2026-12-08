// QA baseline, deliberately unchanged from the approved gameplay and economy.
// A leaderboard uses the existing .45 target-width record namespace; a rules
// change requires a separate leaderboard/save policy. Never retune v1 ledger
// validation by merely changing historical constants.
export const BALANCE = Object.freeze({
  rules: Object.freeze({chargeMs:950,targetWidth:.45,flightMs:500,madeBounceMs:1420,missBounceMs:890,recoveryMs:900,misses:3}),
  firstClear: Object.freeze({'first-hoop':10,'two-hoops':20,'defense-intro':20,'streak-lesson':20,'perfect-lesson':25,'rooftop-challenge':35}),
  free: Object.freeze({coinsPerGoal:1,cap:10}),
  ad: Object.freeze({coins:5,dailyCap:3}),
  prices: Object.freeze({'player:mei-blue':30,'costume:mei:edition-purple':20})
});

// This is a planning scenario, not telemetry or a player-performance prediction.
export function matchesToAfford(price,startingCoins,goalsPerMatch) {
  const remaining=Math.max(0,price-startingCoins);
  const perMatch=Math.min(BALANCE.free.cap,goalsPerMatch*BALANCE.free.coinsPerGoal);
  return remaining===0?0:perMatch>0?Math.ceil(remaining/perMatch):Infinity;
}
