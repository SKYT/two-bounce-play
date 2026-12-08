// Home only: presentation must not settle coins or mutate saved records.
export function renderArcadeRecords(bestElement, historyElement, best, history) {
  bestElement.textContent = String(best);
  historyElement.replaceChildren(...Array.from({length:10},(_,i)=>{
    const row=document.createElement('li'), rank=document.createElement('span'), score=document.createElement('span');
    rank.textContent=String(i+1).padStart(2,'0');
    score.textContent=history[i]==null?'·':String(history[i]);
    if(history[i]==null) score.setAttribute('aria-label','기록 없음');
    row.append(rank,score);
    return row;
  }));
}
