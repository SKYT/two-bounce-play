// Arcade control art is independent from the in-world ball and its collision state.
export function mountShotControl(button) {
  button.type = 'button';
  button.classList.add('arcade-shot');
  button.setAttribute('aria-label', '슛 · 공을 눌렀다 놓기');
  button.setAttribute('aria-describedby', 'status');
  button.innerHTML = `<svg class="arcade-shot-art" viewBox="0 0 80 80" aria-hidden="true" focusable="false">
    <g class="arcade-shot-artwork">
      <g class="arcade-shot-ready" fill="none" stroke="#95ffce" stroke-width="2">
        <path d="M28 8H52L64 15 72 27V53L64 65 52 72H28L16 65 8 53V27L16 15Z"/>
        <path d="M12 11v10m-5-5h10m51 44v10m-5-5h10" stroke="#e4ffaf"/>
      </g>
      <g class="arcade-shot-ball">
        <path d="M30 13h20v3h9v5h6v8h4v22h-4v8h-6v5h-9v3H30v-3h-9v-5h-6v-8h-4V29h4v-8h6v-5h9Z" fill="#2d1b2d"/>
        <path d="M31 17h18v3h9v5h5v6h3v18h-3v8h-6v4h-8v3H31v-3h-8v-4h-6v-8h-3V31h3v-6h5v-5h9Z" fill="#ed791f"/>
        <path d="M31 17h18v3h-9v3H28v4h-7v7h-7v-3h3v-6h5v-5h9Z" fill="#ffb844"/>
        <path d="M61 33h5v16h-3v8h-6v4h-8v3H31v-3h-8v-4h15v-3h13v-4h7v-9h3Z" fill="#be481e"/>
        <path d="M40 17v47M14 40h52M22 25l6 4 4 5 1 6-1 6-4 5-5 5m35-31-6 4-4 5-1 6 1 6 4 5 5 5" fill="none" stroke="#442130" stroke-width="2.5"/>
        <path d="M27 24h6v3h-6z" fill="#ffe099"/>
      </g>
      <g class="arcade-shot-wind" fill="none" stroke-width="3">
        <path d="M8 28l4-8 10-8 13-5h14l8 3M72 52l-4 8-10 8-13 5H31l-8-3" stroke="#94ffe7"/>
        <path d="M4 38l2-6m70 10-2 6M66 20l5 7-2 7m-55 26-5-7 2-7" stroke="#fff2b0"/>
      </g>
      <g class="arcade-shot-release" stroke="#ffdf75" stroke-width="3">
        <path d="M59 15l6-9m0 14 10-5m-12 12 12 1"/>
      </g>
    </g>
    <g class="arcade-shot-locked" stroke="#ffc28e" stroke-width="2" fill="none">
      <path d="M8 32l-4 8 4 8m64-16 4 8-4 8"/>
    </g>
  </svg>`;
}

/** The engine becomes ready only after the recovered ball is available. */
export function shotControlState(phase, elapsed, blocked = false) {
  if (blocked) return 'locked';
  if (phase === 'ready') return 'ready';
  if (phase === 'hold') return 'charging';
  if (phase === 'flight' && elapsed >= 0 && elapsed < 135) return 'release';
  return 'locked';
}

export function paintShotControl(button, phase, elapsed, blocked = false) {
  const state = shotControlState(phase, elapsed, blocked);
  if (button.dataset.shotState === state) return;
  button.dataset.shotState = state;
  button.setAttribute('aria-disabled', String(state === 'release' || state === 'locked'));
}
