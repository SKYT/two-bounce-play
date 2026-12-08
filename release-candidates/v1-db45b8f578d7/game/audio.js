let audio, muted = false, chargeCue;
// Sound on/off (Toss checklist): muted tones are skipped, and the context is suspended so nothing lingers.
export function setMuted(value) {
  muted = !!value;
  if (muted) { stopShotCharge(); audio?.suspend().catch(() => {}); }
}
export const isMuted = () => muted;
// Sound stops at once in the background and comes back on return (Toss checklist).
export function pauseAudio() { stopShotCharge(); audio?.suspend().catch(() => {}); }
export function resumeAudio() { if (!muted) audio?.resume().catch(() => {}); }
export function enableAudio() {
  if (muted) return;
  try {
    audio ??= new AudioContext();
    audio.resume().catch(() => {});
  } catch {}
}
export function tone(frequency, duration) {
  if (muted || !audio || audio.state !== 'running') return;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.frequency.setValueAtTime(frequency,now);
  oscillator.frequency.exponentialRampToValueAtTime(frequency*.45,now+duration);
  gain.gain.setValueAtTime(.12,now);
  gain.gain.exponentialRampToValueAtTime(.001,now+duration);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  oscillator.start();
  oscillator.stop(now+duration);
}

export function swish() {
  if (muted || !audio || audio.state !== 'running') return;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * .15), audio.sampleRate);
  const samples = buffer.getChannelData(0);
  for (let i = 0; i < samples.length; i++) samples[i] = (Math.random()*2-1) * .25 * (1-i/samples.length)**3;
  const noise = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2800;
  noise.buffer = buffer;
  noise.connect(filter);
  filter.connect(audio.destination);
  noise.onended = () => { noise.disconnect(); filter.disconnect(); };
  noise.start();
}

// A bounded rising cue can start in the same pointer gesture as resume().
export function startShotCharge() {
  if (muted || !audio) return;
  stopShotCharge();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  const now = audio.currentTime;
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(125, now);
  oscillator.frequency.exponentialRampToValueAtTime(530, now + .95);
  gain.gain.setValueAtTime(.001, now);
  gain.gain.linearRampToValueAtTime(.072, now + .045);
  gain.gain.exponentialRampToValueAtTime(.043, now + .9);
  gain.gain.exponentialRampToValueAtTime(.001, now + 1.45);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  const cue = { oscillator, gain };
  chargeCue = cue;
  oscillator.onended = () => {
    if (chargeCue === cue) chargeCue = undefined;
    oscillator.disconnect();
    gain.disconnect();
  };
  oscillator.start(now);
  oscillator.stop(now + 1.45);
}

export function stopShotCharge() {
  if (!chargeCue || !audio) return;
  const {oscillator, gain} = chargeCue;
  chargeCue = undefined;
  const now = audio.currentTime;
  if (audio.state !== 'running') {
    // Disconnect synchronously: never resume a cancelled cue on foreground.
    try { oscillator.disconnect(); gain.disconnect(); } catch {}
    oscillator.stop(now);
    return;
  }
  gain.gain.cancelScheduledValues(now);
  gain.gain.setTargetAtTime(.0001, now, .003);
  oscillator.stop(now + .018);
}

export function shotLaunchSound() {
  if (muted || !audio || audio.state !== 'running') return;
  const now = audio.currentTime;
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.type = 'triangle';
  oscillator.frequency.setValueAtTime(670, now);
  oscillator.frequency.exponentialRampToValueAtTime(185, now + .105);
  gain.gain.setValueAtTime(.085, now);
  gain.gain.exponentialRampToValueAtTime(.001, now + .105);
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.onended = () => { oscillator.disconnect(); gain.disconnect(); };
  oscillator.start(now);
  oscillator.stop(now + .11);
}

/** One short arcade chime; a personal best adds a second higher note. */
export function arcadeComboSound(record){
  if(muted||!audio||audio.state!=='running')return;
  const notes=record?[1040,1390]:[864];
  for(const [i,hz] of notes.entries()){
    const oscillator=audio.createOscillator(),gain=audio.createGain();
    const start=audio.currentTime+i*.13;
    oscillator.type='triangle';
    oscillator.frequency.value=hz;
    gain.gain.setValueAtTime(.001,start);
    gain.gain.exponentialRampToValueAtTime(.09,start+.008);
    gain.gain.exponentialRampToValueAtTime(.001,start+.18);
    oscillator.connect(gain);
    gain.connect(audio.destination);
    oscillator.onended=()=>{oscillator.disconnect();gain.disconnect();};
    oscillator.start(start);oscillator.stop(start+.185);
  }
}
