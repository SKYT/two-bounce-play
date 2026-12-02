// "My players": players made in the creator from a shared form's parts. A recipe is a few ids; it turns into the
// same data a player.json holds, so the game, the stage and the portraits treat it like any other form player.
// Every choice comes from the form (heads, tops, bottoms) and from the roster (shot rhythm of players on that
// form), so a new part or player drawn by GPT shows up here with no extra data.

import {ACCESSORIES, SLOTS, selectedAccessories} from './accessories.js?v=4c20393';
import {SKIN_TONES} from './skin.js?v=4c20393';
import {COLORS} from './recolor.js?v=4c20393';
import {FACE_SLOTS, faceFor, validFace} from './face.js?v=4c20393';
import {courtHeadAllowed} from './court-hair.js?v=4c20393';

export const MAX_CUSTOM = 5;
export const HEIGHTS = [{id: 's', name: '작게', heightM: 1.62}, {id: 'm', name: '보통', heightM: 1.70},
  {id: 'l', name: '크게', heightM: 1.78}];
export const HANDS = [{id: 'right', name: '오른손'}, {id: 'left', name: '왼손'}];
const RHYTHM_KEYS = ['releaseMs', 'jump', 'strideM', 'flightMotion', 'useShotRig'];

// Forms that players can be made from, with their choices. roster: the loaded Map of players.
export function formsOf(roster) {
  const forms = new Map();
  for (const spec of roster.values()) {
    if (!spec.composed || spec.custom) continue;
    const form = spec.composed;
    if (!forms.has(form.id)) forms.set(form.id, {id: form.id, name: form.name, form, rhythms: []});
    // each original player on the form lends its shot timing as a rhythm preset
    const timing = Object.fromEntries(RHYTHM_KEYS.filter(k => spec[k] !== undefined).map(k => [k, spec[k]]));
    timing.poses = {flight: spec.poses.flight};
    forms.get(form.id).rhythms.push({id: spec.id, name: spec.name + ' 리듬', timing});
  }
  // body types in their natural order (slim → glamour), so the creator lists them that way and opens on the first
  const rank = entry => {
    const i = BODY_ORDER.indexOf(bodyLabel(entry.name));
    return i < 0 ? BODY_ORDER.length : i;
  };
  return new Map([...forms.entries()].sort(([, a], [, b]) => rank(a) - rank(b)));
}

// "여성 · 노말 (쌔미 기준)" → "노말": the build part of a form's name, shown as the creator's body choice.
export const BODY_ORDER = ['왜소형', '마른몸', '노멀', '노말', '중간', '건강 볼륨', '근육형', '글래머'];
export function bodyLabel(name = '') {
  return name.split('·').pop().replace(/\(.*\)/, '').trim() || name;
}

// Another body type, keeping every choice the new form also offers (same part ids are the same garment).
export function switchForm(recipe, entry) {
  const kit = recipe.kit === 'court' && entry.form.faceData && entry.form.skin?.court?.wardrobe ? 'court' : undefined;
  const c = choicesOf(entry, kit), keep = (list, id, fallback) => list.some(x => x.id === id) ? id : fallback;
  return {...recipe, kit, face: faceFor(recipe.face, entry.form.faceData), ...Object.fromEntries(SLOTS.filter(slot => recipe[slot] && (!entry.form.accessoryMask || kit === 'court')).map(slot => [slot, undefined])), form: entry.id, skinTone: entry.form.skin ? recipe.skinTone : undefined,
    head: c.heads.length ? keep(c.heads, recipe.head, entry.form.defaultHead ?? c.heads[0].id) : undefined,
    top: keep(c.tops, recipe.top, c.tops[0].id), bottom: keep(c.bottoms, recipe.bottom, c.bottoms[0].id),
    rhythm: keep(c.rhythms, recipe.rhythm, c.rhythms[0].id), ...(kit === 'court' ? {topColor:undefined,bottomColor:undefined} : {})};
}

export function choicesOf(entry, kit) {
  const {form} = entry;
  const list = parts => Object.entries(parts || {}).map(([id, part]) => ({id, name: part.name}));
  // colour '' is the garment as drawn; the rest are hue variants (game/recolor.js)
  const colors = [{id: '', name: '기본'}, ...COLORS.map(({id, name, swatch}) => ({id, name, swatch}))];
  const equipment = Object.fromEntries(SLOTS.map(slot => [slot, form.accessoryMask
    ? [{id: '', name: '기본'}, ...ACCESSORIES[slot]] : []]));
  const court = kit === 'court' && form.faceData && form.skin?.court?.wardrobe;
  const catalogue = form.faceData;
  const face = catalogue ? Object.fromEntries(FACE_SLOTS.map(s => [s, catalogue.options[s].map(id => ({id, name: catalogue.labels[id]}))])) : null;
  return {...(court ? Object.fromEntries(SLOTS.map(s => [s, []])) : equipment), face, facePresets: catalogue ? Object.entries(catalogue.presets).map(([id, value]) => ({id, name: catalogue.labels[id], value})) : [], kits: catalogue && form.skin?.court?.wardrobe ? [{id:'',name:'기존 의상'}, {id:'court',name:'코트 신형'}] : [], skinTones: form.skin ? [{id: '', name: '기본'}, ...SKIN_TONES] : [], heads: court ? list(form.heads).filter(h=>courtHeadAllowed(form,h.id)).map(h=>h.id===form.defaultHead?h:{...h,name:h.name+' (뒤머리 검수)'}) : list(form.heads), tops: list(court ? form.skin.court.wardrobe.top : form.tops), bottoms: list(court ? form.skin.court.wardrobe.bottom : form.bottoms),
    rhythms: entry.rhythms.map(({id, name}) => ({id, name})), hands: HANDS, heights: HEIGHTS, colors};
}

export function switchKit(recipe, entry, kit) {
  return switchForm({...recipe, kit: kit || undefined}, entry);
}

// The first choice of everything: a valid starting recipe for the creator.
export function defaultRecipe(entry, name = '내 선수') {
  const c = choicesOf(entry);
  return {v: RECIPE_VERSION, form: entry.id, head: entry.form.defaultHead ?? c.heads[0]?.id, top: c.tops[0].id, bottom: c.bottoms[0].id,
    hand: 'right', rhythm: c.rhythms[0].id, height: 'm', name, ...(entry.form.faceData ? {face:faceFor(undefined,entry.form.faceData)} : {})};
}

export function randomRecipe(entry, name, random = Math.random, kit) {
  const c = choicesOf(entry, kit), pick = list => list[Math.floor(random() * list.length)].id;
  // half the time the garment keeps its drawn colour
  const color = () => random() < 0.5 ? undefined : pick(c.colors.slice(1));
  return {v: RECIPE_VERSION, form: entry.id, head: c.heads.length ? pick(c.heads) : undefined, top: pick(c.tops), bottom: pick(c.bottoms),
    topColor: kit==='court'?undefined:color(), bottomColor: kit==='court'?undefined:color(), hand: pick(c.hands), rhythm: pick(c.rhythms), height: pick(c.heights), name, ...(kit==='court'?{kit}:{}), ...(c.face?{face:Object.fromEntries(FACE_SLOTS.map(s=>[s,pick(c.face[s])]))}:{})};
}

// Is every id still offered by the form and the roster? (a shared code or an old save may name removed parts)
export function validRecipe(recipe, forms) {
  const entry = forms.get(recipe?.form);
  if (!entry) return false;
  if (recipe.v !== undefined && (!Number.isInteger(recipe.v)||recipe.v<1||recipe.v>RECIPE_VERSION)) return false;
  if (recipe.kit !== undefined && (recipe.kit !== 'court' || !entry.form.faceData || !entry.form.skin?.court?.wardrobe)) return false;
  if (!validFace(recipe.face,entry.form.faceData)) return false;
  if (recipe.kit==='court' && (recipe.topColor||recipe.bottomColor)) return false;
  const c = choicesOf(entry, recipe.kit), has = (list, id) => list.some(x => x.id === id);
  return SLOTS.every(slot => !recipe[slot] || has(c[slot], recipe[slot])) && (!recipe.skinTone || has(c.skinTones, recipe.skinTone)) && has(c.tops, recipe.top) && has(c.bottoms, recipe.bottom) && has(c.rhythms, recipe.rhythm) &&
    has(c.hands, recipe.hand) && has(c.heights, recipe.height) && (!c.heads.length || has(c.heads, recipe.head)) &&
    [recipe.topColor, recipe.bottomColor].every(id => !id || has(c.colors, id)) &&
    typeof recipe.name === 'string' && recipe.name.trim().length > 0;
}

// player.json-shaped data for a recipe (only after validRecipe).
export function recipeData(recipe, forms) {
  const entry = forms.get(recipe.form);
  const rhythm = entry.rhythms.find(r => r.id === recipe.rhythm);
  // The creator's selection opens first. The dressing room also offers the other parts on this form.
  const court = recipe.kit === 'court' ? entry.form.skin.court : null;
  const wardrobe = {
    top: [recipe.top, ...Object.keys(court ? court.wardrobe.top : entry.form.tops).filter(id => id !== recipe.top)],
    bottom: [recipe.bottom, ...Object.keys(court ? court.wardrobe.bottom : entry.form.bottoms).filter(id => id !== recipe.bottom)]
  };
  return {name: recipe.name.trim().slice(0, 8), status: 'custom', custom: true, form: recipe.form, head: recipe.head,
    hand: recipe.hand, heightM: HEIGHTS.find(h => h.id === recipe.height).heightM,
    ...structuredClone(rhythm.timing), wardrobe,
    ...(recipe.face ? {face:faceFor(recipe.face,entry.form.faceData)} : {}),
    ...(court ? {courtKit:true, hands:court.hands, useShotRig:false} : {}),
    ...(SLOTS.some(slot => recipe[slot]) ? {equipment: selectedAccessories(recipe)} : {}),
    ...(recipe.topColor || recipe.bottomColor || recipe.skinTone ? {colors: {...(recipe.skinTone ? {skin: recipe.skinTone} : {}), top: recipe.topColor || undefined, bottom: recipe.bottomColor || undefined}} : {})};
}

// Share codes: the recipe as compact JSON in base64url (UTF-8 safe for Korean names).
const SHORT = {form: 'f', head: 'h', top: 't', bottom: 'b', topColor: 'tc', bottomColor: 'bc', skinTone: 'st', hand: 's', rhythm: 'r',
  height: 'k', name: 'n', wristband: 'wb', headband: 'hb', shoes: 'sh', face:'fc', kit:'kt'};
export function encodeRecipe(recipe) {
  const compact = Object.fromEntries(Object.entries(SHORT).filter(([k]) => recipe[k] !== undefined).map(([k, s]) => [s, recipe[k]]));
  const bytes = new TextEncoder().encode(JSON.stringify({v: RECIPE_VERSION, ...compact}));
  let text = '';
  for (const b of bytes) text += String.fromCharCode(b);
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}
export function decodeRecipe(code) {
  try {
    const text = atob(code.replaceAll('-', '+').replaceAll('_', '/'));
    const data = JSON.parse(new TextDecoder().decode(Uint8Array.from(text, c => c.charCodeAt(0))));
    if (!(Number.isInteger(data.v) && data.v >= 1 && data.v <= RECIPE_VERSION)) return null;
    const recipe = Object.fromEntries(Object.entries(SHORT).filter(([, s]) => data[s] !== undefined).map(([k, s]) => [k, data[s]]));
    return migrateRecipe({...recipe, v: data.v});
  } catch {
    return null;
  }
}

// Recipe versions. v1 recipes (saved and shared before 2026-11-28 evening) named lara's mannequin "female-normal";
// it is now "female-healthy", and "female-normal" is the saemi-based mannequin. Old recipes move once.
export const RECIPE_VERSION = 3;
const RENAMED_V1 = {'female-normal': 'female-healthy'};
export function migrateRecipe(recipe) {
  if (!recipe || typeof recipe !== 'object' || (recipe.v ?? 1) >= RECIPE_VERSION) return recipe;
  const v = recipe.v ?? 1;
  if (v !== 1 && v !== 2) return recipe;
  return {...recipe, form: v === 1 ? (RENAMED_V1[recipe.form] ?? recipe.form) : recipe.form, v: RECIPE_VERSION};
}

// Saved recipes get ids my-1 … my-5; a new one takes the first free number.
export function nextCustomId(saved) {
  for (let n = 1; n <= MAX_CUSTOM; n++) if (!saved.some(r => r.id === 'my-' + n)) return 'my-' + n;
  return null;
}
