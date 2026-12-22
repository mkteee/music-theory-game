import type { Phrase } from '../theory/phrases';

const STORAGE_KEY = 'technotheory.sound.v1';
export const STEP_SECONDS = 0.32;
const NOTE_SECONDS = 0.55;

// Not in TypeScript's DOM types: so far only Safari has the Audio Session API.
type AudioSessionNavigator = Navigator & { audioSession?: { type: string } };

let context: AudioContext | null = null;
let playing: { bus: GainNode; voices: OscillatorNode[] } | null = null;
let muted = readMuted();
const listeners = new Set<() => void>();

function readMuted(): boolean {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === 'off';
  } catch {
    return false;
  }
}

export const isMuted = () => muted;

export function subscribeMuted(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function setMuted(value: boolean): void {
  muted = value;
  if (muted) releaseAudio();
  else unlockAudio();
  try {
    window.localStorage.setItem(STORAGE_KEY, muted ? 'off' : 'on');
  } catch {
    // Storage disabled: the choice lasts until the app is closed.
  }
  listeners.forEach((listener) => { listener(); });
}

/** iOS mutes web audio with the silent switch unless the page asks for "playback". */
function setAudioSession(type: 'playback' | 'auto') {
  const { audioSession } = navigator as AudioSessionNavigator;
  if (audioSession) audioSession.type = type;
}

/** Browsers only start audio from a tap or key press, so call this from the handler. */
export function unlockAudio(): void {
  if (muted || typeof AudioContext === 'undefined') return;
  setAudioSession('playback');
  context ??= new AudioContext();
  // Not only "suspended": iOS also has an "interrupted" state, e.g. after a phone call.
  if (context.state !== 'running') context.resume().catch(() => undefined);
}

function stop(): void {
  if (!playing || !context) return;
  const { bus, voices } = playing;
  const now = context.currentTime;
  bus.gain.setTargetAtTime(0, now, 0.01); // a short fade, a hard cut would click
  for (const voice of voices) voice.stop(now + 0.08);
  playing = null;
}

/** Stops the sound and gives the audio output back to other apps. */
export function releaseAudio(): void {
  if (!context) return;
  stop();
  context.suspend().catch(() => undefined);
  setAudioSession('auto');
}

/** Plays a phrase, replacing whatever is still sounding. Does nothing while muted. */
export function play(phrase: Phrase): void {
  unlockAudio();
  if (muted || !context) return;
  stop();
  const ctx = context;
  const bus = ctx.createGain();
  bus.gain.value = 0.5;
  bus.connect(ctx.destination);
  const start = ctx.currentTime + 0.03;
  const voices = phrase.flatMap((step, i) =>
    step.map((midi) => pluck(ctx, bus, midi, start + i * STEP_SECONDS, 1 / Math.sqrt(step.length))),
  );
  playing = { bus, voices };
}

/** A short synth pluck: a sawtooth through a closing low-pass filter. */
function pluck(ctx: AudioContext, out: AudioNode, midi: number, at: number, level: number): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const pitch = 440 * 2 ** ((midi - 69) / 12);
  osc.frequency.value = pitch;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(3200, pitch * 3), at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(700, pitch * 1.5), at + NOTE_SECONDS);

  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(0.5 * level, at + 0.01);
  envelope.gain.exponentialRampToValueAtTime(0.001, at + NOTE_SECONDS);

  osc.connect(filter).connect(envelope).connect(out);
  osc.start(at);
  osc.stop(at + NOTE_SECONDS);
  return osc;
}
