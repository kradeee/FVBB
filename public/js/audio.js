// Suoni sintetizzati con WebAudio; solo le voci sono registrazioni (assets/snd/voices.mp3).
let ac, master, noise, voices, vbuf, vol = .7;
// inizio e durata di ogni grido nel file
const VOICE = {die: [[0.0, 0.82], [0.94, 0.99], [2.05, 0.56], [2.73, 0.81], [3.66, 0.89], [4.67, 1.05], [5.84, 1.33], [7.29, 0.84], [8.25, 2.145], [10.515, 1.645], [12.28, 1.815], [14.215, 1.315]], hurt: [[15.65, 0.48], [16.25, 0.53], [16.9, 0.51], [17.53, 0.62], [18.27, 0.57], [18.96, 0.51], [19.59, 0.4], [20.11, 0.43], [20.66, 0.435], [21.215, 0.57], [21.905, 0.645], [22.67, 0.545]]};
export function setVolume(v) { vol = v; if (master) master.gain.value = v; }
export function unlock() {
  if (!ac) {
    ac = new (window.AudioContext || window.webkitAudioContext)(); const c = ac.createDynamicsCompressor();
    master = ac.createGain(); master.gain.value = vol; master.connect(c); c.connect(ac.destination);
    noise = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate); const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ac.state === 'suspended') ac.resume();
  voices ??= fetch('/assets/snd/voices.mp3?v=4').then(r => r.arrayBuffer()).then(b => ac.decodeAudioData(b)).then(b => { vbuf = b; }).catch(() => {});
}
const L = { x: 0, y: 0, z: 0, yaw: 0 };
export function listener(x, y, z, yaw) { L.x = x; L.y = y; L.z = z; L.yaw = yaw; }

/** Uscita spazializzata: volume, pan e filtro passa-basso dipendono dalla distanza. */
function out(pos, gain, range = 60) {
  const g = ac.createGain(); let v = gain, node = g;
  if (pos) {
    const dx = pos[0] - L.x, dz = pos[2] - L.z, d = Math.hypot(dx, dz, pos[1] - L.y); if (d > range * 3) return null;
    v *= 1 / (1 + Math.pow(d / (range * .3), 1.6));
    const r = (dx * Math.cos(L.yaw) - dz * Math.sin(L.yaw)) / (d || 1), p = ac.createStereoPanner(); p.pan.value = Math.max(-.85, Math.min(.85, r * Math.min(1, d / 3)));
    const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = Math.max(600, 16000 - d * 170); g.connect(f); f.connect(p); node = p;
  }
  g.gain.value = v; node.connect(master); return g;
}
function burst(to, t, dur, type, f0, f1, g, q = .7) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), a = ac.createGain(); s.buffer = noise; f.type = type; f.Q.value = q;
  f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + dur); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + dur);
  s.connect(f); f.connect(a); a.connect(to); s.start(t, Math.random()); s.stop(t + dur);
}
function tone(to, t, dur, type, f0, f1, g) {
  const o = ac.createOscillator(), a = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + dur);
  a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(.001, t + dur); o.connect(a); a.connect(to); o.start(t); o.stop(t + dur);
}
//        corpo Hz, durata, brillantezza, volume
const GUN = [[190, .16, 3800, .5], [230, .11, 4600, .4], [150, .17, 3600, .55], [95, .32, 2400, .8], [80, .55, 3000, .95], [120, .2, 3000, .6]];
const S = {
  shot(o, t, id) { const [f, d, b, g] = GUN[id]; burst(o, t, d, 'lowpass', b, 300, g); burst(o, t, .03, 'highpass', 2500, 4000, g * .6); tone(o, t, d * .7, 'triangle', f * 1.8, f * .4, g * .9); burst(o, t + .05, d * 2.6, 'bandpass', 900, 200, g * .16); },
  step(o, t) { burst(o, t, .07, 'lowpass', 500 + Math.random() * 300, 120, .3); },
  land(o, t) { burst(o, t, .13, 'lowpass', 420, 80, .5); },
  // colpi a segno: tonfi e schiocchi, nessuna nota
  hit(o, t) { burst(o, t, .055, 'lowpass', 1900, 350, .5); burst(o, t, .018, 'highpass', 2600, 3400, .1); },
  head(o, t) { burst(o, t, .035, 'bandpass', 3000, 1400, .75, 1.1); burst(o, t + .008, .09, 'lowpass', 1100, 160, .6); },
  kill(o, t) { burst(o, t, .13, 'lowpass', 1000, 110, .95); burst(o, t + .012, .05, 'bandpass', 2100, 850, .5, .9); burst(o, t + .07, .2, 'lowpass', 340, 60, .6); },
  ow(o, t) { burst(o, t, .12, 'lowpass', 900, 150, .7); tone(o, t, .12, 'sine', 150, 60, .5); },
  click(o, t) { burst(o, t, .03, 'highpass', 3000, 3500, .25); },
  // 0 il caricatore si stacca, 1 si aggancia, 2 l'otturatore scorre
  reload(o, t, [d, L]) { for (const [k, n] of L) { const a = t + d * k; if (n === 2) { burst(o, a, .09, 'bandpass', 1500, 3200, .34, 1.6); burst(o, a + .07, .04, 'bandpass', 2600, 1300, .45, 2); } else { burst(o, a, .05, 'bandpass', n ? 2300 : 1700, n ? 1000 : 2200, n ? .5 : .3, 2); tone(o, a, .04, 'square', n ? 300 : 420, 170, n ? .08 : .04); } } },
  fall(o, t) { burst(o, t, .16, 'lowpass', 340, 60, .8); burst(o, t + .09, .1, 'bandpass', 900, 400, .16); },
  plate(o, t) { burst(o, t, .25, 'bandpass', 700, 1500, .3); burst(o, t + .85, .05, 'bandpass', 1500, 700, .7, 1.2); burst(o, t + .86, .12, 'lowpass', 420, 120, .7); },
  boom(o, t) { burst(o, t, 1.3, 'lowpass', 1700, 50, 1.5); tone(o, t, .6, 'sine', 95, 25, 1.4); burst(o, t, .06, 'highpass', 1500, 3000, .7); },
  got(o, t) { burst(o, t, .1, 'bandpass', 900, 2200, .22, .8); burst(o, t + .09, .045, 'bandpass', 1500, 800, .3, 1.3); },
  box(o, t) { burst(o, t, .3, 'bandpass', 420, 900, .5, 1.5); tone(o, t + .1, .12, 'triangle', 220, 160, .4); },
  msg(o, t) { tone(o, t, .1, 'sine', 520, 520, .14); tone(o, t + .12, .16, 'sine', 690, 690, .14); },
  ping(o, t) { tone(o, t, .18, 'sine', 1250, 1240, .16); },
  jump(o, t) { burst(o, t, .1, 'lowpass', 700, 250, .16); },
  whoosh(o, t) { burst(o, t, .22, 'bandpass', 500, 1800, .25, 1.2); },
};
export function play(n, { pos, gain = 1, range, arg } = {}) { if (!ac || ac.state !== 'running') return; const o = out(pos, gain, range); if (o) S[n](o, ac.currentTime + .001, arg); }

/** Grido registrato: 'die' o 'hurt'. seed rende riconoscibile la voce di ciascuno. */
const lastV = {};
export function voice(kind, seed, { pos, gain = 1, range = 60 } = {}) {
  if (!vbuf || ac?.state !== 'running') return; const o = out(pos, gain, range), L = VOICE[kind]; if (!o) return; let i = Math.random() * L.length | 0; if (i === lastV[kind]) i = (i + 1) % L.length; lastV[kind] = i;
  const s = ac.createBufferSource(); s.buffer = vbuf; s.playbackRate.value = .88 + (seed * 37 % 17) / 17 * .2 + Math.random() * .04; s.connect(o); s.start(0, L[i][0], L[i][1]);
}

/** Rotore dell'elicottero: ronzio continuo regolato dalla distanza. */
let rotor;
export function heli(d) {
  if (!ac) return;
  if (!rotor) {
    const s = ac.createBufferSource(), f = ac.createBiquadFilter(), am = ac.createGain(), lfo = ac.createOscillator(), lg = ac.createGain(), g = ac.createGain();
    s.buffer = noise; s.loop = true; f.type = 'lowpass'; f.frequency.value = 420; am.gain.value = .5; lfo.frequency.value = 13; lg.gain.value = .5; lfo.connect(lg); lg.connect(am.gain); g.gain.value = 0;
    s.connect(f); f.connect(am); am.connect(g); g.connect(master); s.start(); lfo.start(); rotor = g;
  }
  rotor.gain.setTargetAtTime(d > 200 ? 0 : 1.1 / (1 + Math.pow(d / 22, 1.8)), ac.currentTime, .1);
}
