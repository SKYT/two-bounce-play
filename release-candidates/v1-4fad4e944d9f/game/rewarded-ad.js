// One rewarded-ad lifecycle. No reward on load, impression, click or dismissal.
// Ignore callbacks from old requests and unsubscribe on every terminal path.
export function createRewardedAd(api, onChange = () => {}, {loadMs=20000,showMs=180000,readyMs=120000}={}) {
  let phase='idle', note='', generation=0, timer=null, cleanup=null;
  function clear() {
    clearTimeout(timer);timer=null;
    const stop=cleanup;cleanup=null;
    try { stop?.(); } catch {}
  }
  function transition(next,message='') {phase=next;note=message;onChange();}
  function reset() {
    if (phase==='showing') return false;
    ++generation;clear();transition('idle');return true;
  }
  function prepare() {
    if (!api || phase!=='idle') return false;
    const turn=++generation;
    transition('loading','광고 준비 중');
    const fail=message=>{
      if(turn!==generation||phase!=='loading')return;
      ++generation;clear();transition('idle',message);
    };
    timer=setTimeout(()=>fail('광고 로드 시간 초과'),loadMs);
    try {
      cleanup=api.load({options:{adGroupId:api.id},
        onEvent:event=>queueMicrotask(()=>{
          if(turn!==generation||phase!=='loading'||event?.type!=='loaded')return;
          clear();transition('ready');
          timer=setTimeout(()=>{if(turn===generation&&phase==='ready'){++generation;clear();transition('idle','광고를 다시 준비해 주세요.');}},readyMs);
        }),
        onError:()=>queueMicrotask(()=>fail('광고를 불러오지 못했어요.'))});
    } catch {fail('광고를 불러오지 못했어요.');}
    return true;
  }
  function show(onReward,onDone) {
    if (!api || phase!=='ready')return false;
    clear();
    const turn=++generation;
    let earned=false;
    transition('showing','광고 시청 중');
    const active=()=>turn===generation&&phase==='showing';
    function finish(reason) {
      if(!active())return;
      ++generation;clear();transition('idle');
      onDone({earned,reason});
    }
    timer=setTimeout(()=>finish('timeout'),showMs);
    try {
      cleanup=api.show({options:{adGroupId:api.id},
        onEvent:event=>queueMicrotask(()=>{
          if(!active())return;
          if(event?.type==='userEarnedReward'&&!earned){
            earned=true;onReward();
          } else if(event?.type==='dismissed')finish('dismissed');
          else if(event?.type==='failedToShow')finish('failed');
        }),
        onError:()=>queueMicrotask(()=>finish('failed'))});
    } catch {finish('failed');}
    return true;
  }
  return {prepare,show,reset,get phase(){return phase;},get note(){return note;}};
}
