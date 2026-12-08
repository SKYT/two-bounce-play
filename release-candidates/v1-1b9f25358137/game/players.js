// Players are data: game/players/index.json lists them, game/players/<id>/player.json describes each one.
// Adding a player or an outfit never needs a code change.
import {asset} from './version.js';
import {composeOutfit, prefetchParts} from './compose.js';
import {decodeFaceCatalog} from './face.js';
import {courtHeadAllowed} from './court-hair.js';
import {SKIN_TONES} from './skin.js';

const home = new URL('./players/', import.meta.url);
const forms = new URL('./forms/', import.meta.url);

async function readJson(url) {
  if (url.protocol === 'file:') { // Node tests read straight from disk
    const {readFile} = await import(/* Node only */ 'node:' + 'fs/promises');
    return JSON.parse(await readFile(url, 'utf8'));
  }
  const response = await fetch(url);
  if (!response.ok) throw new Error(url.pathname + ' ' + response.status);
  return response.json();
}

// Turn the JSON's relative sheet paths into versioned URLs; keep everything else as written.
export function resolvePlayer(id, data, base = new URL(id + '/', home)) {
  const spec = {...data, id, atlas: asset(data.sheet, base)};
  if (data.costumes?.length) {
    spec.costumes = data.costumes.map(c => ({...c, atlas: asset(c.sheet, base),
      motionAtlas: c.motionSheet ? asset(c.motionSheet, base) : null}));
    spec.motionAtlas = spec.costumes.find(c => c.sheet === data.sheet)?.motionAtlas;
  }
  return spec;
}

// A form is a shared body with interchangeable parts (game/forms/<form>/). A player that names a form
// takes its rig (cells, hands, timing) from the form and picks tops, bottoms and a head from it.
async function loadForm(name, base) {
  const dir = new URL(name + '/', base);
  const [form, rig, motion] = await Promise.all(['form.json', 'rig.json', 'motion.json']
    .map(file => readJson(asset(file, dir)).catch(() => null)));
  const urls = {body: asset(form.costumeBody ?? form.body, dir), tops: {}, bottoms: {}, topDetails: {}, bottomDetails: {}, heads: {}, headMasks: {}, motionMasks: {},
    front: form.layers?.front ? asset(form.layers.front, dir) : null,
    grip: form.layers?.grip ? asset(form.layers.grip, dir) : null};
  if (form.accessoryMask) urls.accessoryMask = asset(form.accessoryMask, dir);
  if (form.skin) urls.skinMask = asset(form.skin.mask, dir);
  for (const [id, part] of Object.entries(form.tops)) {
    urls.tops[id] = asset(part.sheet, dir);
    if (part.detailSheet) urls.topDetails[id] = asset(part.detailSheet, dir);
    if (part.motionMask) urls.motionMasks[id] = asset(part.motionMask, dir);
  }
  for (const [id, part] of Object.entries(form.bottoms)) {
    urls.bottoms[id] = asset(part.sheet, dir);
    if (part.detailSheet) urls.bottomDetails[id] = asset(part.detailSheet, dir);
  }
  for (const [id, head] of Object.entries(form.heads || {})) {
    urls.heads[id] = asset(head.sheet, dir);
    urls.headMasks[id] = asset(head.mask, dir);
  }
  const faceData = form.faceCatalog ? await readJson(asset(form.faceCatalog,dir)).then(decodeFaceCatalog).catch(error=>{console.warn('face catalogue unavailable',error);return null;}) : null;
  return {...form, id: name, base: dir, rig, motion, urls, ...(faceData ? {faceData} : {})};
}

export function resolveFormPlayer(id, data, form, playerDir = new URL(id + '/', home)) {
  const court = data.courtKit ? form.skin?.court : null;
  if(data.courtKit && (!court || !courtHeadAllowed(form,data.head??form.defaultHead)))throw new Error('court hair is not registered');
  const head = data.head ?? form.defaultHead;
  const scale = form.heads?.[head] ? form.detailScale : 1;
  const wardrobe = {top: {}, bottom: {}};
  for (const slot of ['top', 'bottom']) {
    for (const part of data.wardrobe[slot]) {
      const known = (court ? court.wardrobe[slot] : form[slot + 's'])[part];
      if (!known) throw new Error(`${id}: ${form.id} has no ${slot} "${part}"`);
      wardrobe[slot][part] = known.name;
    }
  }
  const costumes = [];
  for (const top of data.wardrobe.top) for (const bottom of data.wardrobe.bottom) {
    costumes.push({id: top + '-' + bottom, name: wardrobe.top[top] + ' · ' + wardrobe.bottom[bottom], top, bottom, head,
      ...(data.face ? {face:data.face} : {}),
      ...(court ? {courtKit:true} : {}),
      ...(data.equipment ? {equipment: data.equipment} : {}),
      ...(data.colors ? {colors: data.colors} : {})});
  }
  const shotRig = !court && data.useShotRig && !data.hands && !data.handPose ? form.shotRig : null;
  const pose = court ? null : data.handPose ?? shotRig;
  const poseDir = data.handPose ? playerDir : form.base;
  const handPose = pose && {sheet: asset(pose.map ?? pose.sheet, poseDir), remap: Boolean(pose.map), grip: asset(pose.grip, poseDir)};
  const hands = (court?.hands ?? data.hands ?? form.rig.hands).map((center, cell) => pose?.centers?.[cell] ?? center);
  return {...form.rig, ...data, hands, handPose, shotRig, poses: {...form.rig.poses, ...data.poses}, id, wardrobe, costumes, atlas: null,
    cellSize: court ? 256 : form.rig.cellSize * scale, ...(court ? {courtWardrobe:true} : {}), flightMotion: data.flightMotion ?? form.motion?.flight, composed: form};
}

// Pixels for one outfit: composed players are built in the browser, the rest point at their sheet files.
export async function outfitArt(spec, costumeId, skinTone = undefined, includeUrl = true) {
  const costume = costumesOf(spec).find(c => c.id === costumeId) || costumesOf(spec)[0];
  if (spec.composed) {
    const selected = spec.courtWardrobe && !spec.custom && skinTone ? {...costume, colors: {...costume.colors, skin: skinTone}} : costume;
    const art = await composeOutfit(spec.composed, selected, spec.handPose);
    return {...(includeUrl ? {url:art.url} : {}), atlasImage: art.sheet, motionImage: art.motion, gripImage: art.grip, atlas: null, motionAtlas: null};
  }
  return {url: costume.atlas.href, atlas: costume.atlas, motionAtlas: costume.motionAtlas ?? spec.motionAtlas ?? null};
}

export function prefetchWardrobe(spec) {
  if (spec.composed && !spec.courtWardrobe) prefetchParts(spec.composed, spec.costumes, spec.handPose);
}

// Artwork registered to the court master has its own hand positions and part catalogue.
function courtWardrobe(base, fitting) {
  const court = base.composed.skin.court;
  const names = slot => Object.fromEntries(Object.entries(court.wardrobe[slot]).map(([id, part]) => [id, part.name]));
  const optional = fitting ? {none: '미착용'} : {};
  const wardrobe = {top: {...optional, ...names('top')}, bottom: {...optional, ...names('bottom')}};
  const costumes = [];
  for (const [top, upper] of Object.entries(wardrobe.top)) {
    for (const [bottom, lower] of Object.entries(wardrobe.bottom)) {
      const bare = top === 'none' && bottom === 'none';
      costumes.push({id: bare ? 'gray' : top + '-' + bottom, top, bottom,
        name: bare ? '바디 원형' : [top !== 'none' && upper, bottom !== 'none' && lower].filter(Boolean).join(' · '),
        head: base.head, ...(base.face?{face:base.face}:{}), courtKit: true, mannequin: fitting, colors: {skin: fitting ? 'gray' : 'peach'}});
    }
  }
  return {...base, courtWardrobe: true, hands: court.hands, handPose: null, shotRig: null, wardrobe, costumes};
}

// Trial entries use the original painted poses, their ball centers and matching fingertip mask.
export function addMannequinTrials(roster) {
  for (const base of [...roster.values()]) {
    if (!base.mannequinTrial || !base.composed?.skin || base.custom) continue;
    const form = base.composed, id = base.id + '-mannequin';
    if (form.skin.court?.wardrobe) {
      roster.set(base.id, courtWardrobe(base, false));
      roster.set(id, {...courtWardrobe(base, true), id, name: base.name + ' 마네킹', mannequinTrial: false, mannequin: true});
      continue;
    }
    const costume = {id: 'gray', name: '회색 마네킹', mannequin: true, head: base.head, colors: {skin: 'gray'}};
    roster.set(id, {...base, id, name: base.name + ' 마네킹', mannequinTrial: false, mannequin: true,
      hands: form.skin.court?.hands ?? form.rig.hands, shotRig: null, handPose: null, wardrobe: null, costumes: [costume]});
  }
}

// Add "my players" (creator recipes already turned into player data) after the original players.
// entries: [[id, data]]. Broken ones are skipped like broken player.json files.
export function addCustomPlayers(roster, entries) {
  const form = [...roster.values()].find(s => s.composed)?.composed;
  for (const [id, data] of entries) {
    const host = [...roster.values()].find(s => s.composed?.id === data.form)?.composed ?? (data.form === form?.id ? form : null);
    if (!host) continue;
    try { roster.set(id, resolveFormPlayer(id, data, host)); } catch (error) { console.warn(`custom ${id} skipped:`, error); }
  }
  return roster;
}

// The arcade player build has one canonical selection. Reuse the same metadata,
// court wardrobe and compositor as the editor so saved skin tone and grip agree.
export async function loadArcadePlayer(savedTone, base = home, formBase = forms) {
  const id = 'saemi', costume = 'tank-dolphin';
  const dir = new URL(id + '/', base);
  const data = await readJson(asset('player.json', dir));
  if (!data.form) throw new Error('arcade player needs a registered form');
  const form = await loadForm(data.form, formBase);
  if (data.useShotRig) form.shotRig = await readJson(asset('shot-rig.json', form.base));
  const canonical = resolveFormPlayer(id, data, form, dir);
  if (!canonical.mannequinTrial || !form.skin?.court?.wardrobe) throw new Error('arcade court wardrobe unavailable');
  const spec = courtWardrobe(canonical, false);
  if (!spec.costumes.some(entry => entry.id === costume)) throw new Error('arcade default outfit unavailable');
  const tone = SKIN_TONES.some(entry => entry.id === savedTone) ? savedTone : 'peach';
  return {...spec, ...await outfitArt(spec, costume, tone, false)};
}

export async function loadRoster(base = home, formBase = forms) {
  const index = await readJson(asset('index.json', base));
  const formCache = new Map(), shotRigs = new Map();
  // One broken player.json or form must not take the whole roster down: skip it and say why.
  const entries = await Promise.all(index.order.map(async id => {
    try {
      const data = await readJson(asset(id + '/player.json', base));
      if (!data.form) return [id, resolvePlayer(id, data, new URL(id + '/', base))];
      if (!formCache.has(data.form)) formCache.set(data.form, loadForm(data.form, formBase));
      const form = await formCache.get(data.form);
      if (data.useShotRig) {
        if (!shotRigs.has(data.form)) shotRigs.set(data.form, readJson(asset('shot-rig.json', form.base)));
        form.shotRig = await shotRigs.get(data.form);
      }
      return [id, resolveFormPlayer(id, data, form, new URL(id + '/', base))];
    } catch (error) {
      console.warn(`player ${id} skipped:`, error);
      return null;
    }
  }));
  const players = new Map(entries.filter(Boolean));
  if (!players.size) throw new Error('no player could be loaded');
  const defaultId = players.has(index.default) ? index.default : [...players.keys()][0];
  return Object.assign(players, {defaultId});
}

// Home-screen portraits: one sheet built when publishing (scripts/build-portraits.py). Missing in a
// source checkout; the home screen then falls back to each player's own sheet.
export async function loadPortraits(base = home) {
  try {
    const meta = await readJson(asset('portraits.json', base));
    return {...meta, url: asset('portraits.webp', base)};
  } catch {
    return null;
  }
}

export function initialPlayer(roster, requested, saved) {
  if (roster.has(requested)) return requested;
  return roster.has(saved) ? saved : roster.defaultId;
}

// A player's outfits share every cell, hand and timing; only the sheet differs.
export function costumesOf(spec) {
  return spec.costumes?.length ? spec.costumes : [{id: 'base', name: '기본', atlas: spec.atlas}];
}

export function initialCostume(spec, requested, saved) {
  const list = costumesOf(spec);
  return (list.find(c => c.id === requested) || list.find(c => c.id === saved) || list[0]).id;
}

