// Only new, opt-in editions are sold. Every previously available player,
// outfit and creator recipe remains free. These demo SKUs reuse existing art
// and the registered recolor pipeline. IDs remain stable when labels change.
import {BALANCE} from './balance.js';
import {buyUnlock, ownsUnlock, validWallet} from './wallet.js';
export const catalog = [
  {id:'player:mei-blue',kind:'player',base:'mei',player:'mei-blue',outfit:'edition-blue',
    name:'메이 블루 에디션',description:'기존 메이와 같은 슛 리듬 · 파란색 한정 프리셋',price:BALANCE.prices['player:mei-blue'],source:'mint-leggings',colors:{top:'blue',bottom:'teal'}},
  {id:'costume:mei:edition-purple',kind:'costume',base:'mei',player:'mei',outfit:'edition-purple',
    name:'메이 퍼플 트레이닝',description:'기존 의상을 활용한 보라색 코스튬',price:BALANCE.prices['costume:mei:edition-purple'],source:'mint-graphite',colors:{top:'purple'}}
];

function sourceFor(roster,item) {
  const base=roster.get(item.base);
  const source=base?.costumes?.find(c=>c.id===item.source);
  return base?.composed && source && !source.courtKit ? {base,source} : null;
}
export function shopItems(roster) {
  return catalog.filter(item=>sourceFor(roster,item));
}
export function purchaseItem(wallet,roster,id) {
  const item=shopItems(roster).find(item=>item.id===id);
  return item && validWallet(wallet) ? buyUnlock(wallet,item.id,item.price) : wallet;
}
// A locked edition is never present in the playable roster. Query params and
// stored selections therefore cannot bypass ownership. Existing IDs are untouched.
export function addOwnedEditions(roster,wallet) {
  if (!validWallet(wallet)) return roster;
  for (const item of shopItems(roster)) {
    if (!ownsUnlock(wallet,item.id)) continue;
    const {base,source}=sourceFor(roster,item);
    const outfit={...source,id:item.outfit,name:item.name,colors:{...source.colors,...item.colors},premium:true};
    if (item.kind==='player') {
      if (!roster.has(item.player)) roster.set(item.player,{...base,id:item.player,name:item.name,
        wardrobe:null,costumes:[outfit],premium:true,mannequinTrial:false});
    } else if (!base.costumes.some(c=>c.id===item.outfit)) {
      roster.set(item.base,{...base,costumes:[...base.costumes,outfit]});
    }
  }
  return roster;
}
