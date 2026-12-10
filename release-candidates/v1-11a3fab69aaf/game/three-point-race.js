export const RACE_GOAL=10;
export const SHOT_CHANCE=.60;
export const MIN_LANES=2, MAX_LANES=12;
export function laneCount(n){return Number.isInteger(n)&&n>=MIN_LANES&&n<=MAX_LANES;}
export function validLineup(ids, count, roster){
  return laneCount(count)&&ids.length===count&&new Set(ids).size===count&&ids.every(id=>roster.has(id));
}

// Finish order depends only on in-flight basket events, not the selected prediction,
// character, placement, display frame rate, or the order of render calls.
export function createRace(ids,random=Math.random){
  if(!laneCount(ids.length)||new Set(ids).size!==ids.length)throw new Error('Invalid roster');
  const lineup=ids.map(id=>({id,goals:0,next:960+random()*400,tie:random(),shots:[]}));
  const hits=[];
  let winner=null;
  let finishAt=0;
  for(let i=0;i<2400;i++){
    const lane=lineup.reduce((a,b)=>a.next<b.next||a.next===b.next&&a.tie<=b.tie?a:b);
    const at=lane.next, hit=random()<SHOT_CHANCE;
    const shot={at,release:at-520,prepare:at-880,hit,side:random()<.5?-1:1};
    lane.shots.push(shot);
    if(hit){
      const goals=++lane.goals;
      hits.push({id:lane.id,at,goals});
      if(goals===RACE_GOAL){winner=lane.id;finishAt=at;break;}
    }
    lane.next+=1000+random()*410;
  }
  if(!winner)throw new Error('Could not generate a race');
  // The final unfinished shots are visible but cannot score after the winner.
  for(const p of lineup)if(p.id!==winner&&p.next-880<finishAt){
    p.shots.push({at:p.next,release:p.next-520,prepare:p.next-880,hit:false,side:1});
  }
  return {winner,finishAt,hits,lanes:lineup.map(({id,shots,tie})=>({id,shots,tie}))};
}

export function scoreAt(race,ms){
  const now=Math.max(0,Math.min(ms,race.finishAt));
  const rows=new Map(race.lanes.map(p=>[p.id,{id:p.id,goals:0,lastGoal:Infinity,tie:p.tie}]));
  for(const hit of race.hits){
    if(hit.at>now)break;
    const row=rows.get(hit.id);
    row.goals++;row.lastGoal=hit.at;
  }
  return [...rows.values()].sort((a,b)=>b.goals-a.goals||(a.lastGoal===b.lastGoal?0:a.lastGoal-b.lastGoal)||a.tie-b.tie);
}

export function pointsOnArc(n,x,y,radiusX,radiusY){
  // Even horizontal spacing keeps shoulders apart, including on a narrow phone.
  return Array.from({length:n},(_,i)=>{
    const u=(i/(n-1)*2-1)*.965;
    return {x:x+radiusX*u,y:y+radiusY*Math.sqrt(1-u*u)};
  });
}

export const SCORE_TICK_MS=360, RESULT_HOLD_MS=480;

export function raceHudAt(race,ms,animationMs=ms){
  const rows=scoreAt(race,ms);
  const byId=new Map(rows.map(row=>[row.id,{
    goals:row.goals,
    tick:row.goals?Math.max(0,1-(animationMs-row.lastGoal)/SCORE_TICK_MS):0
  }]));
  return {byId,leader:rows[0]?.goals>0?rows[0].id:null};
}

// Each round shuffles a set of non-overlapping slots instead of sampling
// arbitrary points that could stack bodies and score pops on a small screen.
export function createFormation(ids,random=Math.random){
  const slots=Array.from({length:MAX_LANES},(_,i)=>i);
  for(let i=slots.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [slots[i],slots[j]]=[slots[j],slots[i]];
  }
  return ids.map((id,i)=>({id,slot:slots[i],jitterX:(random()-.5)*.24,jitterY:(random()-.5)*.38}));
}
export function formationPoints(formation,wide){
  const columnCount=wide?6:4;
  return formation.map(({id,slot,jitterX,jitterY})=>{
    const row=Math.floor(slot/columnCount), col=slot%columnCount;
    const spread=wide?6.0:5.55;
    const x=(2*col/(columnCount-1)-1)*spread+(row%2?1:-1)*(wide?.20:.53)+jitterX;
    const y=(wide?4.5+row*6.7:3.35+row*4.13)+jitterY;
    return {id,x,y};
  });
}
