const shotBallDefs=id=>`<defs>
      <radialGradient id="${id}-orange" cx="31%" cy="24%" r="78%">
        <stop offset="0%" stop-color="#ffbe63"/>
        <stop offset="52%" stop-color="#ef842e"/>
        <stop offset="100%" stop-color="#bd4e22"/>
      </radialGradient>
      <clipPath id="${id}-surface"><circle cx="40" cy="40" r="27.4"/></clipPath>
    </defs>`;
const shotBallBody=id=>`<g class="arcade-shot-ball">
        <circle class="arcade-shot-orb" cx="40" cy="40" r="30" fill="#2d1b2d"/>
        <circle cx="40" cy="40" r="27.4" fill="url(#${id}-orange)"/>
        <path d="M40 11v58M11 40h58M20 20c8 6 13 13 13 20s-5 14-13 20m40-40c-8 6-13 13-13 20s5 14 13 20"
          clip-path="url(#${id}-surface)" fill="none" stroke="#442130" stroke-width="2.5"/>
      </g>`;
export function lifeBallArt(index){
  const id='arcade-life-'+index;
  return `<svg viewBox="10 10 60 60" aria-hidden="true" focusable="false">${shotBallDefs(id)}${shotBallBody(id)}</svg>`;
}

// Arcade control art is independent from the in-world ball and its collision state.
export function mountShotControl(button) {
  button.type = 'button';
  button.classList.add('arcade-shot');
  button.setAttribute('aria-label', '슛 · 공을 눌렀다 놓기');
  button.setAttribute('aria-describedby', 'status');
  button.innerHTML = `<svg class="arcade-shot-art" viewBox="0 0 80 80" aria-hidden="true" focusable="false">
    ${shotBallDefs('arcade-shot')}
    <ellipse class="arcade-shot-locked" cx="40" cy="73" rx="14" ry="2.8" fill="#422238"/>
    <g class="arcade-shot-artwork">
      <g class="arcade-shot-ready" fill="none" stroke="#95ffce" stroke-width="2">
        <path d="M28 8H52L64 15 72 27V53L64 65 52 72H28L16 65 8 53V27L16 15Z"/>
        <path d="M12 11v10m-5-5h10m51 44v10m-5-5h10" stroke="#e4ffaf"/>
      </g>
      ${shotBallBody('arcade-shot')}
      <g class="arcade-shot-wind" fill="none" stroke-width="3">
        <path d="M8 28l4-8 10-8 13-5h14l8 3M72 52l-4 8-10 8-13 5H31l-8-3" stroke="#94ffe7"/>
        <path d="M4 38l2-6m70 10-2 6M66 20l5 7-2 7m-55 26-5-7 2-7" stroke="#fff2b0"/>
      </g>
      <g class="arcade-shot-release" stroke="#ffdf75" stroke-width="3">
        <path d="M59 15l6-9m0 14 10-5m-12 12 12 1"/>
      </g>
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
