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
  const flipMs=reduced?0:180, shuffleMs=reduced?0:420, revealMs=reduced?100:430;
  const owner=Symbol('card-deal');
  running.set(container,owner);
  const current=()=>running.get(container)===owner&&dialog.open&&isCurrent();
  const paint=(phase,message,items)=>{
    container.dataset.dealPhase=phase;
    help.textContent=message;
    container.replaceChildren(...items);
  };
  if(!cards.some(card=>card.dataset.recruit)){
    paint('direct','카드 내용을 읽고 아이템 하나를 고르세요.',cards);
    cards[0]?.focus();
    return;
  }
  const previews=cards.map(card=>{
    const preview=card.cloneNode(true);
    preview.disabled=true;
    return preview;
  });
  const shuffle=document.createElement('button');
  shuffle.type='button';
  shuffle.className='arcade-card-shuffle-trigger';
  shuffle.textContent='카드 섞기';
  shuffle.onclick=()=>{
    if(!current()||container.dataset.dealPhase!=='preview')return;
    shuffle.disabled=true;
    container.dataset.dealPhase='flip';
    help.textContent='카드를 뒤집는 중…';
    schedule(showBacks,flipMs);
  };
  paint('preview','선수 조각 등장! 카드를 다 읽었으면 카드 섞기를 누르세요.',[...previews,shuffle]);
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
      back.onclick=()=>{
        if(!current()||container.dataset.dealPhase!=='choose')return;
        paint('reveal',card.dataset.recruit?'선택한 선수 조각을 받아요.':'선택한 아이템을 적용해요.',[card]);
        card.disabled=true;
        schedule(()=>{
          if(!current())return;
          card.disabled=false;
          card.click();
        },revealMs);
      };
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
