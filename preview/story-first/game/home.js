// Home screen: player cards, outfit buttons and the remembered choice. It knows nothing about the match.
import {initialPlayer, costumesOf, initialCostume, outfitArt, prefetchWardrobe} from './players.js?v=f3b4fd7';

import {SKIN_TONES} from './skin.js?v=f3b4fd7';
import {setupFitReview} from './fit-review.js?v=f3b4fd7';
import {stored} from './storage.js?v=f3b4fd7';
import {rosterBars} from './stats.js?v=f3b4fd7';

// Jump height and release speed under the stage name, as bars scaled to the roster plus the real numbers.
export function showStats(box, stats) {
  if (!box) return;
  box.replaceChildren();
  if (!stats) return;
  for (const [label, bar, value] of [['키', stats.height, stats.heightCm + 'cm'], ['점프', stats.jump, stats.jumpCm + 'cm'],
    ['슛 속도', stats.release, stats.releaseMs + 'ms']]) {
    const track = document.createElement('span');
    track.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('i');
    fill.style.width = Math.round(bar * 100) + '%';
    track.append(fill);
    const name = document.createElement('span'), number = document.createElement('b');
    name.textContent = label; number.textContent = value;
    box.append(name, track, number);
  }
}

// A portrait comes from the published portrait sheet when it exists, otherwise from the player's own sheet
// (url may be a promise: composed outfits are built in the browser first).
function portraitFromSheet(sheet, key) {
  const index = sheet?.entries[key];
  if (index == null) return null;
  const span = document.createElement('span');
  span.className = 'portrait';
  span.setAttribute('aria-hidden', 'true');
  const col = index % sheet.columns, row = Math.floor(index / sheet.columns);
  span.style.backgroundImage = 'url("' + sheet.url.href + '")';
  span.style.backgroundSize = (sheet.columns * 100) + '% ' + (sheet.rows * 100) + '%';
  span.style.backgroundPosition = (sheet.columns > 1 ? col / (sheet.columns - 1) * 100 : 0) + '% ' +
    (sheet.rows > 1 ? row / (sheet.rows - 1) * 100 : 0) + '%';
  return span;
}

function portraitFromAtlas(spec, url) {
  const span = document.createElement('span');
  span.className = 'portrait';
  if (spec.cellSize > spec.drawSize) span.style.imageRendering = 'auto';
  span.setAttribute('aria-hidden', 'true');
  span.style.backgroundSize = (spec.columns * 100) + '% auto';
  Promise.resolve(url).then(href => { span.style.backgroundImage = 'url("' + href + '")'; }).catch(() => {});
  return span;
}

// onChoose(id, costumeId, spec) runs for every choice; it returns a promise that settles when the player is ready.
// remember() stores the choice once the player has loaded.
export function setupHome({roster, portraits, preview, stageName, stageOutfit, stageStats, cardsBox, costumesBox, costumeName, query, onChoose, onLoading = () => {}}) {
  const bars = rosterBars([...roster.values()]);
  const toneBox = document.getElementById('courtTone');
  const explicitTone = query.get('skin');
  const tones = new Map();
  if (SKIN_TONES.some(s => s.id === explicitTone)) tones.set(query.get('player'), explicitTone);
  function toneOf(spec) {
    if (!spec.courtWardrobe || spec.custom) return undefined;
    const saved = tones.get(spec.id) ?? stored.courtTone(spec.id);
    return SKIN_TONES.some(s => s.id === saved) ? saved : (spec.mannequin ? 'gray' : 'peach');
  }
  function showTones(spec, costume) {
    if (!toneBox) return;
    toneBox.hidden = !spec.courtWardrobe || spec.custom;
    if (toneBox.hidden) return;
    const legend = document.createElement('legend');
    legend.textContent = '피부색';
    toneBox.replaceChildren(legend);
    for (const tone of SKIN_TONES) {
      const button = document.createElement('button');
      button.type = 'button';
      button.textContent = tone.name;
      button.setAttribute('aria-pressed', String(toneOf(spec) === tone.id));
      button.style.setProperty('--swatch', tone.swatch);
      button.onclick = () => {
        tones.set(spec.id, tone.id);
        stored.setCourtTone(spec.id, tone.id);
        choose(spec.id, true, costume);
      };
      toneBox.append(button);
    }
  }
  const reviewRoot = document.getElementById('fitReview');
  const review = reviewRoot && setupFitReview(reviewRoot);
  let selected = null;   // the chosen player; a hovered card previews another one until the pointer leaves
  const portrait = (id, costumeId) => {
    const spec = roster.get(id), costume = costumeId ?? costumesOf(spec)[0].id;
    return (!spec.custom && portraitFromSheet(portraits, costume === 'base' ? id : id + '/' + costume)) ||
      (!spec.custom && !spec.courtWardrobe && portraitFromSheet(portraits, id)) ||
      portraitFromAtlas(spec, outfitArt(spec, costume, toneOf(spec)).then(art => art.url));
  };
  const cards = new Map();
  for (const [id, spec] of roster) {
    const card = document.createElement('button');
    card.append(portrait(id), spec.name);
    if (spec.custom) card.dataset.custom = '';
    card.onclick = () => choose(id, true);
    // Mouse hover previews a player on the stage before choosing (touch taps choose straight away).
    card.onpointerenter = event => { if (event.pointerType === 'mouse' && id !== selected) peek(id); };
    card.onpointerleave = event => { if (event.pointerType === 'mouse' && id !== selected) peek(selected); };
    cards.set(id, card);
    cardsBox.append(card);
  }

  function showCostumes(id, chosen) {
    const spec = roster.get(id), list = costumesOf(spec);
    costumesBox.replaceChildren();
    costumesBox.hidden = list.length < 2;
    if (costumesBox.hidden) return;
    const selected = list.find(c => c.id === chosen);
    costumeName.textContent = selected.name;
    if (spec.wardrobe) {
      const card = cards.get(id);
      card.replaceChildren(portrait(id, selected.id), spec.name);
      for (const [slot, label] of [['top', '상의'], ['bottom', '하의']]) {
        const group = document.createElement('fieldset');
        const legend = document.createElement('legend');
        legend.textContent = label;
        group.append(legend);
        for (const [part, name] of Object.entries(spec.wardrobe[slot])) {
          const other = slot === 'top' ? 'bottom' : 'top';
          const outfit = list.find(c => c[slot] === part && c[other] === selected[other]);
          const button = document.createElement('button');
          button.textContent = name;
          button.disabled = !outfit;
          button.setAttribute('aria-pressed', String(selected[slot] === part));
          if (outfit) button.onclick = () => choose(id, true, outfit.id);
          group.append(button);
        }
        costumesBox.append(group);
      }
      return;
    }
    for (const costume of list) {
      const chip = document.createElement('button');
      chip.append(portrait(id, costume.id));
      chip.title = costume.name;
      chip.setAttribute('aria-label', costume.name);
      chip.setAttribute('aria-pressed', String(costume.id === chosen));
      chip.onclick = () => choose(id, true, costume.id);
      costumesBox.append(chip);
    }
  }

  let peeking = 0;
  async function peek(id) {
    if (!preview || !id) return;
    const turn = ++peeking, base = roster.get(id);
    const costume = initialCostume(base, null, stored.costume(id));
    let art;
    try { art = await outfitArt(base, costume, toneOf(base)); } catch { return; }
    if (turn !== peeking) return;
    stageName.textContent = base.name;
    stageOutfit.textContent = costumesOf(base).length > 1 ? costumesOf(base).find(c => c.id === costume).name : '';
    if (stageStats) showStats(stageStats, bars[id]);
    preview.show({...base, ...art}).catch(() => {});
  }

  let latest = 0;
  async function choose(id, remember, costumeId) {
    onLoading();
    selected = id;
    peeking++;   // a choice wins over a pending hover preview
    const turn = ++latest;
    const base = roster.get(id);
    // An explicit click picks from storage; the first load may follow ?costume=.
    const costume = initialCostume(base, costumeId ?? (remember ? null : query.get('costume')), stored.costume(id));
    for (const [key, card] of cards) card.setAttribute('aria-pressed', String(key === id));
    review?.hide();
    showCostumes(id, costume);
    showTones(base, costume);
    const retry = () => choose(id, remember, costume);
    let art;
    try { art = await outfitArt(base, costume, toneOf(base)); } catch { art = null; }
    if (turn !== latest) return; // a newer choice was made while this outfit was being built
    if (!art) return onChoose(null, retry);
    if (review && base.mannequin && base.courtWardrobe) {
      let bare;
      try { bare = costume === 'gray' ? art : await outfitArt(base, 'gray', toneOf(base)); } catch { bare = null; }
      if (turn !== latest) return;
      if (!bare) return onChoose(null, retry);
      review.show(base, costume, bare.atlasImage, art.atlasImage, value => choose(id, true, value), toneOf(base));
      if (!remember && location.hash === '#fitReview') (toneBox ?? reviewRoot).scrollIntoView({block: 'start'});
    }
    if (preview) {
      const outfit = costumesOf(base).find(c => c.id === costume);
      stageName.textContent = base.name;
      stageOutfit.textContent = costumesOf(base).length > 1 ? outfit.name : '';
      if (stageStats) showStats(stageStats, bars[id]);
      preview.show({...base, ...art}).catch(() => {});
    }
    const ready = await onChoose({...base, ...art}, retry, costumesOf(base).find(c => c.id === costume));
    if (turn !== latest) return;
    if (ready) prefetchWardrobe(base);
    if (ready && remember) {
      stored.setPlayer(id);
      if (costumesOf(base).length > 1) stored.setCostume(id, costume);
    }
  }

  choose(initialPlayer(roster, query.get('player'), stored.player()), false);
}
