// Optional weather sounds on the welcome screen, made in the browser (no
// downloads): soft rain, a breeze, distant thunder, or summer cicadas. About
// 8 seconds, fading in and out.
export const WX_SOUND_KEY = "guia-weather-sounds";
let ctx = null; let stopFn = null;

const noise = (c, secs) => {
  const b = c.createBuffer(1, c.sampleRate * secs, c.sampleRate);
  const d = b.getChannelData(0);
  let last = 0;
  for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; last = (last + 0.02 * w) / 1.02; d[i] = w * 0.5 + last * 3; }
  const s = c.createBufferSource(); s.buffer = b; return s;
};

export function stopWeatherSound(fade = 0.4) { try { stopFn?.(fade); } catch { /* fine */ } stopFn = null; }

export function playWeatherSound(mood, secs = 8) {
  if (!mood) return false;
  try {
    ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state !== "running") {
      ctx.resume();
      // A one-sample silent buffer started inside the tap unlocks iPhone audio.
      try { const b = ctx.createBuffer(1, 1, 22050), src0 = ctx.createBufferSource(); src0.buffer = b; src0.connect(ctx.destination); src0.start(0); } catch { /* fine */ }
    }
    stopWeatherSound();
    const c = ctx, t = c.currentTime;
    const out = c.createGain(); out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(1, t + 1.5); out.gain.setValueAtTime(1, t + secs - 2); out.gain.linearRampToValueAtTime(0, t + secs); out.connect(c.destination);
    const nodes = [];
    const src = noise(c, secs); nodes.push(src);
    const f = c.createBiquadFilter(); const g = c.createGain();
    if (mood === "rain" || mood === "storm") { f.type = "bandpass"; f.frequency.value = 1600; f.Q.value = 0.6; g.gain.value = 0.12; }
    else if (mood === "snow" || mood === "wind") {
      // Phone speakers barely play low sounds, so keep the breeze in their range.
      f.type = "lowpass"; f.frequency.value = 1100; g.gain.value = 0.22;
      const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = 0.18; lg.gain.value = 500; lfo.connect(lg).connect(f.frequency); lfo.start(t); lfo.stop(t + secs); nodes.push(lfo);
    } else if (mood === "heat") {
      f.type = "highpass"; f.frequency.value = 4200; g.gain.value = 0.05;
      const am = c.createOscillator(), ag = c.createGain(); am.frequency.value = 22; ag.gain.value = 0.04; am.connect(ag).connect(g.gain); am.start(t); am.stop(t + secs); nodes.push(am);
    }
    src.connect(f).connect(g).connect(out); src.start(t); src.stop(t + secs);
    if (mood === "storm") {
      // A low rumble partway through.
      const rb = noise(c, 3), rf = c.createBiquadFilter(), rg = c.createGain();
      rf.type = "lowpass"; rf.frequency.value = 120; rg.gain.setValueAtTime(0, t + 2.5); rg.gain.linearRampToValueAtTime(0.9, t + 3); rg.gain.exponentialRampToValueAtTime(0.001, t + 5.4);
      rb.connect(rf).connect(rg).connect(out); rb.start(t + 2.5); rb.stop(t + 5.5); nodes.push(rb);
    }
    stopFn = (fade = 0.4) => { const n = c.currentTime; out.gain.cancelScheduledValues(n); out.gain.setValueAtTime(out.gain.value, n); out.gain.linearRampToValueAtTime(0, n + fade); setTimeout(() => nodes.forEach((x) => { try { x.stop(); } catch { /* done */ } }), fade * 1000 + 50); };
    return c.state === "running";
  } catch { return false; }
}
