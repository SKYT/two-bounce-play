// Five ink stops per material. Intermediate values keep the original pixel shading.
export const SKIN_TONES = [
  {id: 'gray', name: '회색 원형', swatch: '#a9a7af', inks: ['302e39','696575','a4a1ad','cbc9d0','eeeef1']},
  {id: 'peach', name: '피치', swatch: '#e8a278', inks: ['432625','95523c','dd9166','f7bc8a','ffe2b0']},
  {id: 'tan', name: '태닝', swatch: '#b87951', inks: ['342120','794631','b8774e','da996a','f4bf8a']},
  {id: 'deep', name: '딥 브라운', swatch: '#8c553d', inks: ['261a1c','533128','855139','af7450','d89c72']}
];
const ramps = new Map(SKIN_TONES.map(t => {
  const rgb = t.inks.map(hex => [0, 2, 4].map(offset => parseInt(hex.slice(offset, offset + 2), 16)));
  const ramp = Array.from({length: 256}, (_, i) => {
    const x = i * 4 / 255, a = Math.min(3, Math.floor(x));
    return rgb[a].map((v, k) => Math.round(v + (rgb[a + 1][k] - v) * (x - a)));
  });
  return [t.id, ramp];
}));

// Mask values: 255 body, 128 face, 0 protected. Garment patches sometimes restore surrounding skin.
export function tintSkin(image, mask, tone, layer = 'body', fabric = []) {
  const ramp = ramps.get(tone);
  if (!image || !mask || !ramp) return image;
  const src = image.data, data = new Uint8ClampedArray(src);
  const fixed = new Set(fabric.map(hex => parseInt(hex, 16)));
  const ratio = mask.width / image.width;
  for (let y = 0; y < image.height; y++) {
    const row = Math.floor(y * ratio) * mask.width;
    for (let x = 0; x < image.width; x++) {
      const i = (y * image.width + x) * 4;
      const material = mask.data[(row + Math.floor(x * ratio)) * 4];
      if (!src[i+3] || !material || (layer === 'head' && material !== 128)) continue;
      const r = src[i], g = src[i+1], b = src[i+2];
      if (layer === 'cloth' || material === 128) {
        // Keep eyes, outlines, fabric, trim and all dyeable threads in their original material.
        if (r < 77 || r - g < 19 || g - b < 10 || fixed.has((r << 16) | (g << 8) | b)) continue;
      }
      const value = Math.round(.299 * r + .587 * g + .114 * b);
      data.set(ramp[value], i);
    }
  }
  return {width: image.width, height: image.height, data};
}
