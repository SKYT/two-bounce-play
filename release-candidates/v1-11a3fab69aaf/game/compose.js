// Mix-and-match outfits are assembled in the game from a shared form (game/forms/<form>/) in layer order
// (docs/part-map.md): body → bottom → top (a tucked top or an over-top bottom swaps those two) → front arms
// (the body's arm pixels come back over the clothes; only a top may stay on them, as a sleeve) → high-density head
// (never over a front arm), plus the takeoff/landing secondary-motion frames.
// The pure functions work on {width, height, data} RGBA images so Node tests can compare them with
// scripts/compose-mannequin.py pixel for pixel. Only composeOutfit() touches the DOM.

import {wearAccessories, loadPlacement, SLOTS} from './accessories.js';
import {asset} from './version.js';
import {tintSkin} from './skin.js';
import {applyFace, faceKey, faceSkinMask} from './face.js';
import {courtHairImage, courtHeadAllowed, courtHairSkinMask} from './court-hair.js';
import {recolor} from './recolor.js';
import {asyncResourceCache, DECODED_BYTES, COMPOSED_BYTES, rgbaBytes} from './resource-cache.js';

// Patch alpha: 0 keeps the pixel underneath, 128 clears it, 255 replaces it.
export function applyPatch(base, part) {
  const out = new Uint8ClampedArray(base.data);
  const src = part.data;
  for (let i = 0; i < out.length; i += 4) {
    const a = src[i + 3];
    if (a === 128) { out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0; }
    else if (a === 255) { out[i] = src[i]; out[i + 1] = src[i + 1]; out[i + 2] = src[i + 2]; out[i + 3] = 255; }
  }
  return {width: base.width, height: base.height, data: out};
}

// Front arms come back over the clothes: a pixel in `front` shows the body, unless the top paints it (a sleeve).
export function restoreFront(dressed, body, top, front) {
  const out = new Uint8ClampedArray(dressed.data);
  for (let i = 0; i < out.length; i += 4) {
    if (!isSet(front, i) || top.data[i + 3] === 255) continue;
    out[i] = body.data[i]; out[i + 1] = body.data[i + 1]; out[i + 2] = body.data[i + 2]; out[i + 3] = body.data[i + 3];
  }
  return {width: dressed.width, height: dressed.height, data: out};
}

// Pixels of `sheet` (scale × the 1x mask) where `mask` is set; the rest transparent.
export function maskSheet(sheet, mask, scale) {
  const out = new Uint8ClampedArray(sheet.data.length);
  for (let y = 0; y < sheet.height; y++) {
    const row = Math.floor(y / scale) * mask.width;
    for (let x = 0; x < sheet.width; x++) {
      if (!isSet(mask, (row + Math.floor(x / scale)) * 4)) continue;
      const i = (y * sheet.width + x) * 4;
      out[i] = sheet.data[i]; out[i + 1] = sheet.data[i + 1]; out[i + 2] = sheet.data[i + 2]; out[i + 3] = sheet.data[i + 3];
    }
  }
  return {width: sheet.width, height: sheet.height, data: out};
}

export function upscale(image, k) {
  if (k === 1) return {...image, data: image.data.slice()};
  const width = image.width * k, height = image.height * k, out = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const row = Math.floor(y / k) * image.width;
    for (let x = 0; x < width; x++) {
      const s = (row + Math.floor(x / k)) * 4, d = (y * width + x) * 4;
      out[d] = image.data[s]; out[d + 1] = image.data[s + 1]; out[d + 2] = image.data[s + 2]; out[d + 3] = image.data[s + 3];
    }
  }
  return {width, height, data: out};
}

// Copy `detail` into `target` wherever `mask` is set and `front` (1x, `scale` smaller) is not;
// boxes map a source cell to a target cell.
function pasteMasked(target, detail, mask, from = [0, 0, detail.width, detail.height], to = [0, 0], front = null, scale = 1) {
  const [sx, sy, w, h] = from, [tx, ty] = to;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const s = ((sy + y) * detail.width + sx + x) * 4;
      if (!isSet(mask, s)) continue;
      if (front && isSet(front, (Math.floor((sy + y) / scale) * front.width + Math.floor((sx + x) / scale)) * 4)) continue;
      const d = ((ty + y) * target.width + tx + x) * 4;
      target.data[d] = detail.data[s]; target.data[d + 1] = detail.data[s + 1];
      target.data[d + 2] = detail.data[s + 2]; target.data[d + 3] = detail.data[s + 3];
    }
  }
}
// Masks are 1-bit PNGs: a set pixel is white (and opaque, if the decoder adds alpha).
const isSet = (mask, i) => mask.data[i] > 0;

export function addHead(sheet, head, scale, cells, cellSize, columns, front = null) {
  const out = upscale(sheet, scale);
  if (!cells) { pasteMasked(out, head.image, head.mask, undefined, undefined, front, scale); return out; }
  const size = cellSize * scale;
  cells.forEach((cell, index) => {
    pasteMasked(out, head.image, head.mask,
      [cell % columns * size, Math.floor(cell / columns) * size, size, size],
      [index % columns * size, Math.floor(index / columns) * size], front, scale);
  });
  return out;
}

// Same arithmetic as scripts/mannequin_motion.py: an elliptical falloff shifts movable pixels vertically.
export function bakeMotion(outfit, mask, motion, amplitude, size, columns) {
  const frames = motion.frames, rows = Math.ceil(frames.length / columns);
  const width = columns * size, height = rows * size, out = new Uint8ClampedArray(width * height * 4);
  const [rx, ry] = motion.radius;
  const at = (img, x, y) => (y * img.width + x) * 4;
  frames.forEach(([cell, cx, cy, direction], index) => {
    const ox = cell % columns * size, oy = Math.floor(cell / columns) * size;
    const dx = index % columns * size, dy = Math.floor(index / columns) * size;
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const s = at(outfit, ox + x, oy + y), d = (dy + y) * width * 4 + (dx + x) * 4;
      out.set(outfit.data.subarray(s, s + 4), d);
    }
    for (let y = cy - ry; y <= cy + ry; y++) {
      for (let x = cx - rx; x <= cx + rx; x++) {
        const weight = Math.max(0, 1 - ((x - cx) / rx) ** 2 - ((y - cy) / ry) ** 2);
        const shift = Math.floor(amplitude * weight + 0.5);
        const sampleY = y - direction * shift;
        if (!shift || x < 0 || x >= size || y < 0 || y >= size || sampleY < 0 || sampleY >= size) continue;
        if (!mask.data[at(mask, ox + x, oy + y) + 3] || !mask.data[at(mask, ox + x, oy + sampleY) + 3]) continue;
        const s = at(outfit, ox + x, oy + sampleY), d = (dy + y) * width * 4 + (dx + x) * 4;
        out.set(outfit.data.subarray(s, s + 4), d);
      }
    }
  });
  return {width, height, data: out};
}

// Detailed clothes and heads share one pixel grid. Promote the other layers of just this outfit.
function matchPartResolution(form, outfit) {
  const {images, rig} = form;
  const top = images.tops[outfit.top], bottom = images.bottoms[outfit.bottom];
  const width = Math.max(top?.width || 0, bottom?.width || 0, images.body.width);
  if (width === images.body.width) return form;
  const scale = width / images.body.width;
  if (scale !== form.detailScale || !form.heads?.[outfit.head ?? form.defaultHead]) {
    throw new Error('Garment detail must match the selected head resolution');
  }
  const fit = img => img && (img.width === width ? img : upscale(img, scale));
  const motionMask = images.motionMasks?.[outfit.top];
  let motion = form.motion;
  if (motionMask && motion?.tops?.[outfit.top]) {
    motion = {...motion, frames: motion.frames.map(([cell,x,y,dir]) => [cell,x*scale,y*scale,dir]),
      radius: motion.radius.map(value => value * scale),
      tops: {...motion.tops, [outfit.top]: motion.tops[outfit.top] * scale}};
  }
  return {...form, detailScale: 1, rig: {...rig, cellSize: rig.cellSize * scale}, motion,
    images: {...images, body: fit(images.body), front: fit(images.front),
      tops: {[outfit.top]: fit(top)}, bottoms: {[outfit.bottom]: fit(bottom)},
      motionMasks: {[outfit.top]: fit(motionMask)}}};
}

// Hand art has its own pixel grid. Stamp it onto the finished atlas or the corresponding
// cells in a motion strip so other body parts keep their native rendering and animation.
function applyHandPose(target, patch, columns, remap, motionFrames = null) {
  const original = remap ? target.data.slice() : null;
  const tile = target.width / columns;
  const sourceTile = patch.width / columns;
  const ratio = sourceTile / tile;
  const count = motionFrames?.length ?? columns * target.height / tile;
  for (let dest = 0; dest < count; dest++) {
    const cell = motionFrames?.[dest][0] ?? dest;
    const sx = (cell % columns) * sourceTile, sy = Math.floor(cell / columns) * sourceTile;
    const dx = (dest % columns) * tile, dy = Math.floor(dest / columns) * tile;
    for (let y = 0; y < tile; y++) {
      const row = (sy + Math.floor(y * ratio)) * patch.width + sx;
      for (let x = 0; x < tile; x++) {
        const src = (row + Math.floor(x * ratio)) * 4;
        const alpha = patch.data[src + 3];
        if (!alpha) continue;
        const dst = ((dy + y) * target.width + dx + x) * 4;
        if (original) {
          // R/G select one pixel in the unmodified dressed cell, including its transparency.
          const px = dx + Math.floor(patch.data[src] / ratio);
          const py = dy + Math.floor(patch.data[src + 1] / ratio);
          const from = (py * target.width + px) * 4;
          target.data.set(original.subarray(from, from + 4), dst);
        } else if (alpha === 128) target.data.fill(0, dst, dst + 4);
        else if (alpha === 255) target.data.set(patch.data.subarray(src, src + 4), dst);
      }
    }
  }
}

// form: parsed form.json with images already decoded. outfit: {top, bottom, head}.
export function buildOutfit(form, outfit) {
  if (outfit.mannequin) {
    const {images, detailScale, rig} = form;
    const body = tintSkin(images.body, images.skinMask, outfit.colors.skin);
    const head = {image: tintSkin(images.heads[outfit.head], images.skinMask, outfit.colors.skin, 'head'),
      mask: images.headMasks[outfit.head]};
    const sheet = addHead(body, head, detailScale, undefined, undefined, undefined, images.front);
    const grip = images.grip ? maskSheet(sheet, images.grip, sheet.width / images.grip.width) : null;
    return {sheet, grip, motion: null, cellSize: rig.cellSize * detailScale};
  }
  form = matchPartResolution(form, outfit);
  const {rig, images} = form;
  // colour variants (game/recolor.js) are made from the part itself: same pixels, another hue
  const tone = outfit.colors?.skin, mask = images.skinMask;
  const wear = (image, layer) => wearAccessories(image, images.accessoryMask, outfit.equipment, layer);
  const body = wear(tintSkin(images.body, mask, tone), 'shoes');
  const tintedTop = tintSkin(images.tops[outfit.top], mask, tone, 'cloth', form.tops[outfit.top]?.dyePalette);
  const tintedBottom = tintSkin(images.bottoms[outfit.bottom], mask, tone, 'cloth', form.bottoms[outfit.bottom]?.dyePalette);
  const top = recolor(tintedTop, outfit.colors?.top, form.tops[outfit.top]?.dyePalette);
  const bottom = recolor(tintedBottom, outfit.colors?.bottom, form.bottoms[outfit.bottom]?.dyePalette);
  // the mannequin is a featureless base layer: it is never shown without a top and a bottom (basic underwear at least)
  if (!top || !bottom) throw new Error(`outfit needs a top and a bottom: ${outfit.top} / ${outfit.bottom}`);
  // default: a top is worn over the bottom; a tucked top or an over-top bottom (long skirt, dress) swaps them
  const bottomOver = form.tops[outfit.top]?.tucked || form.bottoms[outfit.bottom]?.layer === 'over-top';
  let uniform = bottomOver ? applyPatch(applyPatch(body, top), bottom) : applyPatch(applyPatch(body, bottom), top);
  const front = images.front || null;
  if (front) uniform = restoreFront(uniform, body, top, front);
  uniform = wear(uniform, 'wristband');
  const headId = outfit.head ?? form.defaultHead, rawHead=images.heads[headId];
  const reference=images.faceReference ?? rawHead;
  const head = form.heads?.[headId] && {image: wear(tintSkin(applyFace(rawHead,form.faceData,outfit.face,'head',reference), faceSkinMask(mask,form.faceData,outfit.face,'head',rawHead,reference), tone, 'head'), 'headband'),
    mask: images.headMasks[headId]};
  const scale = head ? form.detailScale : 1;
  const sheet = head ? addHead(uniform, head, scale, undefined, undefined, undefined, front) : uniform;
  let motion = null;
  const amplitude = form.motion?.tops?.[outfit.top];
  if (amplitude && images.motionMasks[outfit.top]) {
    const strip = bakeMotion(uniform, images.motionMasks[outfit.top], form.motion, amplitude, rig.cellSize, rig.columns);
    motion = head ? addHead(strip, head, scale, form.motion.frames.map(f => f[0]), rig.cellSize, rig.columns, front) : strip;
  }
  // fingers that close over the ball, drawn again after the ball (layers/grip.png)
  if (images.handPose) {
    applyHandPose(sheet, images.handPose, rig.columns, images.remapHands);
    if (motion) applyHandPose(motion, images.handPose, rig.columns, images.remapHands, form.motion.frames);
  }
  const grip = images.grip ? maskSheet(sheet, images.grip, sheet.width / images.grip.width) : null;
  return {sheet, motion, grip, cellSize: rig.cellSize * scale};
}

// Pure court path: the face is changed before skin and clothes. The held-ball fingers retain court registration.
export function buildCourtOutfit(form,outfit,{body,fingers,mask,bottom,top,hair=null}) {
  const tone=outfit.colors?.skin??'peach';
  const head=outfit.head??form.defaultHead;
  if(!courtHeadAllowed(form,head))throw new Error('court hair is not registered');
  if(head!==form.defaultHead&&(!mask||!hair))throw new Error('missing court hair inputs');
  const hairBody=head===form.defaultHead?body:courtHairImage(body,mask,hair,form.faceData,fingers);
  const faceBody=applyFace(hairBody,form.faceData,outfit.face,'court',body);
  const skin=mask?tintSkin(faceBody,faceSkinMask(courtHairSkinMask(mask,hairBody),form.faceData,outfit.face,'court',hairBody,body),tone):faceBody;
  let sheet=skin;
  if(bottom)sheet=applyPatch(sheet,bottom);
  if(top)sheet=applyPatch(sheet,top);
  return {sheet,grip:maskSheet(skin,fingers,1),motion:null,cellSize:sheet.width/form.rig.columns};
}

// ---- browser side ----

async function decode(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Image unavailable: '+url);
  const blob = await response.blob();
  // No colour management or premultiplication: patch alphas (0/128/255) and colours must survive exactly.
  const bitmap = await createImageBitmap(blob, {premultiplyAlpha: 'none', colorSpaceConversion: 'none'});
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d', {willReadFrequently: true});
    ctx.drawImage(bitmap, 0, 0);
    const {data} = ctx.getImageData(0, 0, bitmap.width, bitmap.height);
    return {width: bitmap.width, height: bitmap.height, data};
  } finally { bitmap.close(); }
}

function toCanvas(image) {
  const canvas = document.createElement('canvas');
  canvas.width = image.width; canvas.height = image.height;
  canvas.getContext('2d').putImageData(new ImageData(image.data, image.width, image.height), 0, 0);
  return canvas;
}

const decoded = asyncResourceCache(DECODED_BYTES);
const outfitCache = asyncResourceCache(COMPOSED_BYTES, 8, art => rgbaBytes(art.sheet)+rgbaBytes(art.motion)+rgbaBytes(art.grip));
const decodeOnce = url => decoded.get(url.href, () => decode(url));
export const compositionCacheStats = () => ({decoded:decoded.stats(), composed:outfitCache.stats()});

// Fetch only what this outfit uses: body, its top and bottom, its head and the top's motion mask.
async function partsFor(form, outfit, pose) {
  const head = outfit.head ?? form.defaultHead, {urls} = form;
  const one = async (map, id) => (map[id] ? {[id]: await decodeOnce(map[id])} : {});
  const topUrls = form.heads?.[head] && urls.topDetails?.[outfit.top] ? urls.topDetails : urls.tops;
  const bottomUrls = form.heads?.[head] && urls.bottomDetails?.[outfit.bottom] ? urls.bottomDetails : urls.bottoms;
  const gripUrl = pose?.grip ?? urls.grip;
  const [body, tops, bottoms, heads, headMasks, motionMasks, front, grip, handPose, skinMask, accessoryMask, faceReference] = await Promise.all([
    decodeOnce(outfit.mannequin ? asset(form.body, form.base) : urls.body), one(topUrls, outfit.top), one(bottomUrls, outfit.bottom),
    one(urls.heads, head), one(urls.headMasks, head), one(urls.motionMasks, outfit.top),
    urls.front ? decodeOnce(urls.front) : null, gripUrl ? decodeOnce(gripUrl) : null,
    pose ? decodeOnce(pose.sheet) : null,
    outfit.colors?.skin && urls.skinMask ? decodeOnce(urls.skinMask) : null,
    outfit.equipment && urls.accessoryMask ? loadPlacement(urls.accessoryMask) : null,
    outfit.face && form.faceData && head!==form.defaultHead ? decodeOnce(urls.heads[form.defaultHead]) : null]);
  return {...form, images: {body, tops, bottoms, heads, headMasks, motionMasks, front, grip, handPose, skinMask, accessoryMask, faceReference, remapHands: pose?.remap}};
}

// A static fitting proof from the master, independent of the animated uniform atlas.
export async function fittingSprite(form, tone, equipment) {
  const [body, mask] = await Promise.all([form.skin.fitting, form.skin.fittingMask].map(path => decodeOnce(asset(path, form.base))));
  const placement = equipment && form.skin.accessoryFitting ? await loadPlacement(asset(form.skin.accessoryFitting, form.base)) : null;
  return toCanvas(wearAccessories(tone === 'gray' ? body : tintSkin(body, mask, tone || 'peach'), placement, equipment));
}

// At most two adjacent candidates, sequentially and only while the latest locker choice is visible.
let prefetchTurn=0;
export function cancelPrefetch() { ++prefetchTurn; }
export function prefetchParts(form, outfits, pose) {
  const turn=++prefetchTurn;
  const later = globalThis.requestIdleCallback || (fn => setTimeout(fn, 300));
  const active=()=>turn===prefetchTurn && typeof document!=='undefined' && !document.hidden && !document.getElementById('home')?.hidden;
  const queue=outfits.filter(outfit => !((outfit.mannequin || outfit.courtKit) && form.skin?.court)).slice(0,2);
  later(async () => {
    for (const outfit of queue) {
      if (!active()) break;
      await partsFor(form, outfit, pose).catch(() => {});
    }
  });
}

// A composed outfit holds a 1024² sheet (4 MB) and more: the creator makes a new one at every head, garment and
// colour change, so only the most recently used ones are kept (phone webviews run out of memory otherwise).
// An entry dropped here is rebuilt when asked for again; anything already drawing it keeps its own canvases.
export const OUTFITS_KEPT = 16;
export function cached(cache, key, make, limit = OUTFITS_KEPT) {
  if (cache.has(key)) {
    const value = cache.get(key);
    cache.delete(key);          // most recent last
    cache.set(key, value);
    return value;
  }
  const value = make();
  cache.set(key, value);
  while (cache.size > limit) cache.delete(cache.keys().next().value);
  return value;
}

export function outfitCompositionKey(form,outfit,pose) {
  const court=(outfit.mannequin||outfit.courtKit)&&form.skin?.court;
  const inputs=court ? [court.sheet,court.grip,court.skinMask,
    court.wardrobe?.top?.[outfit.top]?.sheet,court.wardrobe?.bottom?.[outfit.bottom]?.sheet].map(p=>p??'').join('|') : '';
  return inputs+'|'+form.base.href + '|' + (outfit.mannequin ? 'mannequin' : outfit.courtKit ? 'court' : 'wardrobe') + '|' + outfit.top + '|' + outfit.bottom + '|' + (outfit.head ?? '') + '|' + (outfit.face ? 'face:' : 'legacy:') + faceKey(outfit.face) + '|' +
    (outfit.colors?.skin ?? '') + '|' + (outfit.colors?.top ?? '') + '|' + (outfit.colors?.bottom ?? '') + '|' + SLOTS.map(slot => outfit.equipment?.[slot] || '').join(',') + '|' + (pose?.sheet.href ?? '') + '|' + (pose?.grip.href ?? '');
}
// Returns canvases ready for drawImage and a lazy object URL for CSS portraits.
export async function composeOutfit(form, outfit, pose) {
  const key=outfitCompositionKey(form,outfit,pose);
  return outfitCache.get(key, async () => {
      const court = (outfit.mannequin || outfit.courtKit) && form.skin?.court;
      let built;
      if (court) {
        const load = path => path ? decodeOnce(asset(path, form.base)) : null;
        const tone = outfit.colors?.skin ?? 'peach';
        const head=outfit.head??form.defaultHead;
        if(!courtHeadAllowed(form,head))throw new Error('court hair is not registered');
        const alternate=head!==form.defaultHead;
        const [body, fingers, mask, bottom, top, hair] = await Promise.all([
          load(court.sheet), load(court.grip), (tone !== 'gray' || outfit.face || alternate) && court.skinMask ? load(court.skinMask) : null,
          load(court.wardrobe?.bottom[outfit.bottom]?.sheet), load(court.wardrobe?.top[outfit.top]?.sheet), alternate ? load(form.heads[head].sheet) : null]);
        built=buildCourtOutfit(form,outfit,{body,fingers,mask,bottom,top,hair});
      } else {
        built = buildOutfit(await partsFor(form, outfit, pose), outfit);
      }
      const sheet = toCanvas(built.sheet);
      let url; // PNG encoding is slow: only when a portrait actually needs this outfit as an image URL
      return {sheet, motion: built.motion && toCanvas(built.motion), grip: built.grip && toCanvas(built.grip),
        cellSize: built.cellSize,
        get url() {
          url ??= new Promise(resolve => sheet.toBlob(resolve, 'image/png')).then(blob => URL.createObjectURL(blob));
          return url;
        }};
  });
}
