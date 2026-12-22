// Soft interface sounds made with the Web Audio API (no audio files). The mute choice is kept on the device.
const MUTE_KEY = "duo_muted";
let context: AudioContext | null = null;
let muted: boolean | null = null;

export function isMuted() {
  if (muted === null) {
    try { muted = window.localStorage.getItem(MUTE_KEY) === "1"; } catch { muted = false; }
  }
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  try { window.localStorage.setItem(MUTE_KEY, value ? "1" : "0"); } catch { /* private mode: lasts for this visit */ }
}

function audio() {
  if (typeof window === "undefined" || !("AudioContext" in window) || isMuted()) return null;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume();
    return context;
  } catch { return null; }
}

function tone(ctx: AudioContext, from: number, to: number, delay: number, length: number, peak: number) {
  const start = ctx.currentTime + delay;
  const oscillator = ctx.createOscillator();
  const gain = ctx.createGain();
  oscillator.type = "sine";
  oscillator.frequency.setValueAtTime(from, start);
  oscillator.frequency.exponentialRampToValueAtTime(to, start + length);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  oscillator.connect(gain);
  gain.connect(ctx.destination);
  oscillator.start(start);
  oscillator.stop(start + length + 0.02);
}

// A very soft tap for a sent or received message.
export function playTick() {
  const ctx = audio();
  if (ctx) tone(ctx, 920, 640, 0, 0.07, 0.035);
}

// A short paper rustle for opening an envelope.
export function playPaper(delay = 0) {
  const ctx = audio();
  if (!ctx) return;
  const length = 0.24;
  const start = ctx.currentTime + Math.max(0, delay);
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * length), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
  const source = ctx.createBufferSource();
  const filter = ctx.createBiquadFilter();
  const gain = ctx.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.setValueAtTime(1800, start);
  filter.frequency.exponentialRampToValueAtTime(4200, start + length);
  gain.gain.setValueAtTime(0.045, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  source.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);
  source.start(start);
}

// A light rising chime for winning a game.
export function playWin() {
  const ctx = audio();
  if (!ctx) return;
  [523.25, 659.25, 783.99, 1046.5].forEach((note, index) => tone(ctx, note, note, index * 0.09, 0.26, 0.04));
}
