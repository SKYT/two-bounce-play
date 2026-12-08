// Local virtual currency only. No cash value or payment SDK.
// Story grants and purchases retain stable IDs; completed free matches are
// compacted into a cumulative total + a monotonic settlement high-water mark.
// All balance and entitlement changes are represented in one saved object.
import {BALANCE} from './balance.js';
const VERSION=1;
// These values are part of v1's validation contract. Changes require migration.
export const FREE_REWARD_CAP=BALANCE.free.cap;
export const AD_REWARD=BALANCE.ad.coins, AD_DAILY_CAP=BALANCE.ad.dailyCap;
const adDay = now => Math.floor((now+9*3600000)/86400000); // Korea calendar day
const emptyAds = () => ({through:0,coins:0,day:0,count:0});
const integer = n => Number.isSafeInteger(n) && n >= 0;
const positive = n => integer(n) && n > 0;
const idOK = id => typeof id === 'string' && /^[a-zA-Z0-9:_-]{1,100}$/.test(id);
export const emptyWallet = () => ({v:VERSION, grants:[], free:{through:0,coins:0}, purchases:[]});
export function balance(wallet) {
  return wallet.grants.reduce((n,g)=>n+g.coins,wallet.free.coins+(wallet.ads?.coins??0)) -
    wallet.purchases.reduce((n,p)=>n+p.coins,0);
}
export function validWallet(wallet) {
  if (!wallet || wallet.v!==VERSION || !Array.isArray(wallet.grants) ||
      !Array.isArray(wallet.purchases) || !integer(wallet.free?.through) || !integer(wallet.free?.coins)) return false;
  if (wallet.free.coins > wallet.free.through * FREE_REWARD_CAP) return false;
  for (const list of [wallet.grants,wallet.purchases]) {
    const ids=new Set();
    for (const item of list) {
      if (!item || !idOK(item.id) || !positive(item.coins) || ids.has(item.id)) return false;
      ids.add(item.id);
    }
  }
  if (wallet.ads !== undefined) {
    const a=wallet.ads;
    if (!a || !integer(a.through) || !integer(a.coins) || !integer(a.day) || !integer(a.count) ||
        a.count>AD_DAILY_CAP || a.count>a.through || a.coins!==a.through*AD_REWARD) return false;
  }
  const earned=wallet.grants.reduce((n,g)=>n+g.coins,wallet.free.coins+(wallet.ads?.coins??0));
  const spent=wallet.purchases.reduce((n,p)=>n+p.coins,0);
  return integer(earned) && integer(spent) && earned>=spent;
}
// Missing data starts fresh. Invalid or future data fails closed and is never reset.
export function decodeWallet(raw) {
  if (raw === null) return emptyWallet();
  try { const wallet=JSON.parse(raw);return validWallet(wallet)?wallet:null; }
  catch { return null; }
}
export function grantCoins(wallet,id,coins) {
  if (!validWallet(wallet) || !idOK(id) || !positive(coins) || wallet.grants.some(g=>g.id===id)) return wallet;
  const next={...wallet,grants:[...wallet.grants,{id,coins}]};
  return validWallet(next)?next:wallet;
}
export function reconcileStory(wallet,grants) {
  return grants.reduce((state,grant)=>grantCoins(state,grant.id,grant.coins),wallet);
}
export function settleFreeMatch(wallet,run,goals) {
  if (!validWallet(wallet) || !positive(run) || run<=wallet.free.through || !integer(goals)) return wallet;
  const coins=Math.min(goals*BALANCE.free.coinsPerGoal,FREE_REWARD_CAP);
  const next={...wallet,free:{through:run,coins:wallet.free.coins+coins}};
  return validWallet(next)?next:wallet;
}
// Future shop passes a trusted catalog ID and integer price, not a user-entered price.
// Ownership and spending are the same transaction; no purchase UI in this step.
export function buyUnlock(wallet,id,coins) {
  if (!validWallet(wallet) || !idOK(id) || !positive(coins) || balance(wallet)<coins ||
      wallet.purchases.some(p=>p.id===id)) return wallet;
  const next={...wallet,purchases:[...wallet.purchases,{id,coins}]};
  return validWallet(next)?next:wallet;
}
export const ownsUnlock = (wallet,id) => !!wallet?.purchases.some(p=>p.id===id);

export function adRemaining(wallet,now=Date.now()) {
  if (!validWallet(wallet) || !integer(now)) return 0;
  const a=wallet.ads??emptyAds(), day=adDay(now);
  if(day<a.day)return 0; // clock rollback must not reset the daily cap
  return day===a.day?AD_DAILY_CAP-a.count:AD_DAILY_CAP;
}
// Only the SDK reward event may invoke this in the UI. A duplicate sequence
// or exceeded cap returns the identical wallet; no per-view growing list.
export function settleAdReward(wallet,run,now=Date.now()) {
  if(!adRemaining(wallet,now))return wallet;
  const a=wallet.ads??emptyAds(), day=adDay(now);
  if(!positive(run)||run!==a.through+1)return wallet;
  const next={...wallet,ads:{through:run,coins:a.coins+AD_REWARD,day,count:(day===a.day?a.count:0)+1}};
  return validWallet(next)?next:wallet;
}
