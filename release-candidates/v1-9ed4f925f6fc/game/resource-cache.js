// Weighted LRU for resolved resources; pending requests deduplicate independently.
// Eviction drops the cache reference only: an active renderer may still own it.
export const DECODED_BYTES=32*1024*1024, COMPOSED_BYTES=32*1024*1024;
export const rgbaBytes = image => image ? image.width*image.height*4 : 0;
export function asyncResourceCache(maxBytes, maxEntries=Infinity, weight=rgbaBytes) {
  const ready=new Map(), pending=new Map();
  let bytes=0;
  function get(key,make) {
    if(ready.has(key)){
      const item=ready.get(key);ready.delete(key);ready.set(key,item);
      return Promise.resolve(item.value);
    }
    if(pending.has(key))return pending.get(key);
    const task=Promise.resolve().then(make).then(value=>{
      const size=weight(value);
      if(Number.isFinite(size)&&size>=0&&size<=maxBytes&&maxEntries>0){
        ready.set(key,{value,size});bytes+=size;
        while(bytes>maxBytes||ready.size>maxEntries){
          const oldest=ready.keys().next().value;
          bytes-=ready.get(oldest).size;ready.delete(oldest);
        }
      }
      return value;
    }).finally(()=>pending.delete(key));
    pending.set(key,task);
    return task;
  }
  return {get,stats:()=>({bytes,entries:ready.size,pending:pending.size})};
}
