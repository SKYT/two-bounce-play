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
        <circle class="arcade-shot-orb" cx="40" cy="40" r="30" fill="#2d1b2d"/>
        <circle cx="40" cy="40" r="27.4" fill="#ed791f"/>
        <path d="M14 32a27.4 27.4 0 0 1 42-14c-17-4-33 4-42 14Z" fill="#ffb844"/>
        <path d="M65 29a27.4 27.4 0 0 1-45 29c20 6 40-10 45-29Z" fill="#be481e"/>
        <path d="M40 13v54M13 40h54M22 21c7 6 11 12 11 19s-4 13-11 19m36-38c-7 6-11 12-11 19s4 13 11 19" fill="none" stroke="#442130" stroke-width="2.5" stroke-linecap="round"/>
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
