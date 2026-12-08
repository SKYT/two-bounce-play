// Shared item ids and material palettes. Each form supplies only the placement of the three slots.
export const ACCESSORIES = {
  wristband: [
    {id: 'ivory', name: '아이보리 테리', inks: ['736c68','aaa199','ded9c9','fff4df']},
    {id: 'teal', name: '청록 테리', inks: ['10424a','167178','32aaa1','87e1cd']}
  ],
  headband: [
    {id: 'cherry', name: '체리 헤어밴드', inks: ['71213d','a52d4b','d9526a','ff9a9d']},
    {id: 'gold', name: '골드 헤어밴드', inks: ['805120','bb832b','eeb749','ffe19a']}
  ],
  shoes: [
    {id: 'cobalt', name: '코발트 코트화', inks: ['172437','2e5282','548ac8','e1ecfa']},
    {id: 'coral', name: '코랄 코트화', inks: ['38212e','873f51','d57073','fff0da']}
  ]
};
export const SLOTS = Object.keys(ACCESSORIES);
const palettes = Object.fromEntries(SLOTS.map(slot => [slot,
  Object.fromEntries(ACCESSORIES[slot].map(item => [item.id,
    item.inks.map(hex => [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16))) ]))]));

const placements = new Map();
export function loadPlacement(url) {
  if (!placements.has(url.href)) {
    const decoded = fetch(url).then(response => {
      if (!response.ok) throw new Error('Accessory placement unavailable');
      return response.json();
    }).then(({width, height, runs}) => {
      const data = new Uint8Array(width * height);
      for (const [start, length, slot] of runs) data.fill(slot, start, start + length);
      return {width, height, data};
    }).catch(error => { placements.delete(url.href); throw error; });
    placements.set(url.href, decoded);
  }
  return placements.get(url.href);
}

export function selectedAccessories(recipe) {
  return Object.fromEntries(SLOTS.filter(slot => recipe[slot]).map(slot => [slot, recipe[slot]]));
}

// Keep the alpha and painted outline. Derive fabric and shoe contrast from the original artwork.
export function wearAccessories(image, mask, equipment, layer = 'all') {
  if (!mask || !equipment || !image) return image;
  const inks = [null, ...SLOTS.map(slot => palettes[slot][equipment[slot]])];
  const slotIndex = {wristband: 1, headband: 2, shoes: 3}[layer];
  if (slotIndex && !inks[slotIndex]) return image;
  const out = new Uint8ClampedArray(image.data);
  for (let y = 0; y < image.height; y++) {
    const row = Math.floor((y + .5) * mask.height / image.height) * mask.width;
    for (let x = 0; x < image.width; x++) {
      const p = (y * image.width + x) * 4;
      if (out[p + 3] !== 255) continue;
      const slot = mask.data[row + Math.floor((x + .5) * mask.width / image.width)];
      if (!inks[slot] || (slotIndex && slot !== slotIndex)) continue;
      const light = (out[p] * 3 + out[p+1] * 6 + out[p+2]) / 10;
      // Registered headband fabric stays continuous even over black hair.
      if (light < 17 && slot !== 2) continue;
      const shade = slot === 2 ? (light < 15 ? 0 : light < 55 ? 1 : light < 145 ? 2 : 3)
        : (light < 66 ? 0 : light < 124 ? 1 : light < 190 ? 2 : 3);
      out.set(inks[slot][shade], p);
    }
  }
  return {...image, data: out};
}
