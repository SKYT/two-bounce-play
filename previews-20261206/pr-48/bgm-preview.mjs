const toggle = document.getElementById('simpleSound');
const track = new Audio(new URL('./court-bgm.mp3', import.meta.url));
track.loop = true;
track.preload = 'none';
track.setAttribute('playsinline', '');
let leaving = false;
function sync() {
  if (document.hidden || leaving || toggle.getAttribute('aria-pressed') !== 'true') {
    if (!track.paused) track.pause();
  } else if (track.paused) {
    track.play().catch(() => {}); // First tap retries when autoplay is blocked.
  }
}
document.addEventListener('click', sync);
document.addEventListener('visibilitychange', sync);
window.addEventListener('pagehide', () => { leaving = true; sync(); });
window.addEventListener('pageshow', () => { leaving = false; sync(); });
new MutationObserver(sync).observe(toggle, {attributes:true,attributeFilter:['aria-pressed']});
sync();
