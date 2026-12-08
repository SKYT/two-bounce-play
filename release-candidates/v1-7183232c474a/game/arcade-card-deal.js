// The same options only move: revealing a card never rerolls its effect or price.
export function shuffledCards(cards,random=Math.random){
  const shuffled=[...cards];
  for(let i=shuffled.length-1;i>0;i--){
    const j=Math.floor(random()*(i+1));
    [shuffled[i],shuffled[j]]=[shuffled[j],shuffled[i]];
  }
  return shuffled;
}
export function startArcadeCardDeal({cards,container,dialog,help,isCurrent,random=Math.random,schedule=setTimeout}){
  const reduced=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches??false;
  const flipMs=reduced?0:180, shuffleMs=reduced?0:420;
  const owner=Symbol('card-deal');
  running.set(container,owner);
  const current=()=>running.get(container)===owner&&dialog.open&&isCurrent();
  const paint=(phase,message,items)=>{
    container.dataset.dealPhase=phase;
    help.textContent=message;
    container.replaceChildren(...items);
  };
  function showSelection(card,from){
    if(!current()||container.dataset.dealPhase!==from)return;
    const selected=card.cloneNode(true);
    selected.classList.add('arcade-card-selected');
    const cue=document.createElement('span');
    cue.className='arcade-card-tap-cue';
    cue.textContent='탭해서 적용';
    selected.append(cue);
    selected.onclick=()=>{
      if(!current()||container.dataset.dealPhase!=='reveal'||selected.disabled)return;
      selected.disabled=true;
      card.click();
    };
    paint('reveal','선택한 카드의 효과를 확인하세요.',[selected]);
    selected.focus();
  }
  if(!cards.some(card=>card.dataset.recruit)){
    const visible=cards.map(card=>{
      const item=card.cloneNode(true);
      item.onclick=()=>showSelection(card,'direct');
      return item;
    });
    paint('direct','카드 내용을 읽고 아이템 하나를 고르세요.',visible);
    visible[0]?.focus();
    return;
  }
  const previews=cards.map(card=>{
    const preview=card.cloneNode(true);
    preview.disabled=!card.dataset.recruit;
    return preview;
  });
  const shuffle=previews.find(card=>card.dataset.recruit);
  shuffle.classList.add('arcade-card-shuffle-source');
  const cue=document.createElement('span');
  cue.className='arcade-card-tap-cue';
  cue.textContent='↻ 눌러서 섞기';
  shuffle.append(cue);
  shuffle.onclick=()=>{
    if(!current()||container.dataset.dealPhase!=='preview')return;
    shuffle.disabled=true;
    container.dataset.dealPhase='flip';
    help.textContent='카드를 뒤집는 중…';
    schedule(showBacks,flipMs);
  };
  paint('preview','선수 조각 등장! 다 읽었으면 빛나는 조각 카드를 눌러 섞으세요.',previews);
  shuffle.focus();
  function showBacks(){
    if(!current())return;
    const order=shuffledCards(cards,random);
    const backs=order.map((card,i)=>{
      const back=document.createElement('button');
      back.type='button';
      back.className='arcade-card-back';
      back.textContent='?';
      back.setAttribute('aria-label','뒷면 카드 '+(i+1));
      back.style.setProperty('--deal-swap',String(cards.indexOf(card)-i));
      back.disabled=true;
      back.onclick=()=>showSelection(card,'choose');
      return back;
    });
    paint('shuffle','카드를 섞는 중…',backs);
    schedule(()=>{
      if(!current())return;
      container.dataset.dealPhase='choose';
      help.textContent='뒷면 카드 하나를 고르세요.';
      for(const back of backs)back.disabled=false;
      backs[0]?.focus();
    },shuffleMs);
  }
}
const running=new WeakMap();
