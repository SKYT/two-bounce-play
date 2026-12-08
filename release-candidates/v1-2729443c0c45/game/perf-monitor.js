// Bounded, local-only diagnostics. No network, timers, user IDs or save writes.
// Frame intervals approximate displayed cadence; JS work is not GPU time.
export function createPerfMonitor({capacity=120,reportMs=1000}={}) {
  const ring=new Float64Array(capacity),work=new Float64Array(capacity);
  let cursor=0,count=0,previous=null,lastReport=null,firstReadyMs=null,selectionMs=null;
  function reset() {cursor=0;count=0;previous=null;lastReport=null;}
  function pause() {previous=null;lastReport=null;}
  function ready(ms) {
    if(Number.isFinite(ms)&&ms>=0&&firstReadyMs===null)firstReadyMs=ms;
  }
  function selected(ms) {if(Number.isFinite(ms)&&ms>=0)selectionMs=ms;}
  function sample(timestamp,jsMs) {
    if(!Number.isFinite(timestamp)||!Number.isFinite(jsMs)||jsMs<0)return false;
    const gap=previous===null?0:timestamp-previous;
    previous=timestamp;
    if(gap>0){
      ring[cursor]=gap;work[cursor]=jsMs;
      cursor=(cursor+1)%capacity;count=Math.min(count+1,capacity);
    }
    if(lastReport===null||timestamp-lastReport>=reportMs){lastReport=timestamp;return true;}
    return false;
  }
  function snapshot() {
    const intervals=Array.from(ring.subarray(0,count));
    const times=Array.from(work.subarray(0,count)).sort((a,b)=>a-b);
    const avg=count?intervals.reduce((a,b)=>a+b,0)/count:0;
    const percentile=sorted=>count?sorted[Math.ceil(count*.95)-1]:null;
    return {samples:count,fps:avg?1000/avg:null,frameP95:percentile(intervals.sort((a,b)=>a-b)),jsP95:percentile(times),
      slowFrames:intervals.filter(ms=>ms>1000/30+1).length,firstReadyMs,selectionMs};
  }
  return {sample,snapshot,reset,pause,ready,selected};
}
export function formatPerf(stats,cache,canvas) {
  const fmt=n=>n===null?'—':n.toFixed(1),mb=n=>(n/1048576).toFixed(1);
  return [
    'QA 성능 진단 · 최근 '+stats.samples+'프레임',
    'FPS '+fmt(stats.fps)+' · 프레임 P95 '+fmt(stats.frameP95)+' ms',
    'JS 처리 P95 '+fmt(stats.jsP95)+' ms · 34ms 초과 '+stats.slowFrames+'회',
    '첫 선수 준비 '+fmt(stats.firstReadyMs)+' ms · 선택 준비 '+fmt(stats.selectionMs)+' ms',
    '디코딩 '+mb(cache.decoded.bytes)+' MiB / '+cache.decoded.entries+'개 · 진행 '+cache.decoded.pending,
    '합성 '+mb(cache.composed.bytes)+' MiB / '+cache.composed.entries+'개 · 진행 '+cache.composed.pending,
    'Canvas '+canvas.width+' × '+canvas.height+' px',
    '캐시 추정치 / JS 시간 (전체 RAM·GPU 시간 아님)'
  ].join('\n');
}
