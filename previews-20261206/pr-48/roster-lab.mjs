export const recruits=Object.freeze([
  Object.freeze({id:'saemi',name:'쌔미',cost:0}),
  Object.freeze({id:'lara',name:'라라',cost:10})
]);
export function pickRecruit(owned,hasOffered,roll,force=false){
  if(hasOffered||(!force&&!(roll<.30)))return null;
  return recruits.find(p=>p.cost>0&&!owned.includes(p.id))??null;
}
export const coinReward=goals=>Number.isSafeInteger(goals)&&goals>0?Math.min(10,goals):0;
export function openRoster(storage, demo=false){
  const key='two-bounce-roster:v1:'+(demo?'guided':'normal');
  const baseline=()=>({owned:['saemi'],selected:'saemi',coins:demo?10:0,best:0,runs:[],sound:true,vibration:true});
  function read(fallback){
    try {
      const raw=storage?.getItem(key);
      if(raw==null)return fallback;
      const parsed=JSON.parse(raw); if(!parsed||typeof parsed!=='object')return fallback;
      const owned=['saemi',...recruits.filter(p=>p.cost&&parsed.owned?.includes?.(p.id)).map(p=>p.id)];
      const number=value=>Number.isSafeInteger(value)&&value>=0?value:0;
      return {owned,selected:owned.includes(parsed.selected)?parsed.selected:'saemi',coins:number(parsed.coins),best:number(parsed.best),
        runs:Array.isArray(parsed.runs)?parsed.runs.filter(x=>Number.isSafeInteger(x)&&x>0).sort((a,b)=>b-a).slice(0,10):[],
        sound:parsed.sound!==false,vibration:parsed.vibration!==false};
    } catch {return fallback}
  }
  let state=read(baseline()), settled=false;
  const current=()=>state=read(state);
  function save(next){
    if(!storage)return false;
    try {storage.setItem(key,JSON.stringify(next));state=next;return true}catch{return false}
  }
  return {
    get coins(){return current().coins},
    get selected(){return current().selected},
    owned:id=>current().owned.includes(id),
    offer:(used,roll)=>pickRecruit(current().owned,used,roll,demo),
    buy(id){
      const p=recruits.find(p=>p.id===id&&p.cost>0), s=current();
      if(!p||s.owned.includes(id)||s.coins<p.cost)return false;
      return save({...s,coins:s.coins-p.cost,owned:[...s.owned,id]});
    },
    select(id){const s=current();return s.owned.includes(id)&&save({...s,selected:id})},
    begin(){settled=false},
    settle(goals,streak){
      if(settled||demo)return 0;
      settled=true;
      const s=current(), gain=coinReward(goals);
      return save({...s,coins:s.coins+gain,runs:streak>0?[...s.runs,streak].sort((a,b)=>b-a).slice(0,10):s.runs})?gain:0;
    },
    sound:()=>current().sound,
    setSound:on=>save({...current(),sound:!!on}),
    vibration:()=>current().vibration,
    setVibration:on=>save({...current(),vibration:!!on}),
    best:()=>current().best,
    setBest:best=>!demo&&save({...current(),best}),
    runs:()=>current().runs
  };
}
