import type { Phrase } from '../theory/phrases';
import { phraseTiming, type StepTiming } from './timing';

const STORAGE_KEY = 'technotheory.sound.v1';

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

/**
 * Plays a phrase, replacing whatever is still sounding. Does nothing while muted.
 * `identify`: see phraseTiming.
 */
export function play(phrase: Phrase, identify = false): void {
  unlockAudio();
  if (muted || !context) return;
  stop();
  const ctx = context;
  const bus = ctx.createGain();
  bus.gain.value = 0.5;
  bus.connect(ctx.destination);
  const start = ctx.currentTime + 0.03;
  const voices = phraseTiming(phrase, identify).flatMap((timing, i) => {
    const step = phrase[i] ?? [];
    return step.map((midi) => pluck(ctx, bus, midi, { ...timing, at: start + timing.at }, 1 / Math.sqrt(step.length)));
  });
  playing = { bus, voices };
}

/** A synth pluck: a sawtooth through a closing low-pass filter. While held, it only fades slowly. */
function pluck(ctx: AudioContext, out: AudioNode, midi: number, { at, hold, release }: StepTiming, level: number): OscillatorNode {
  const end = at + hold + release;
  const osc = ctx.createOscillator();
  osc.type = 'sawtooth';
  const pitch = 440 * 2 ** ((midi - 69) / 12);
  osc.frequency.value = pitch;

  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(Math.max(3200, pitch * 3), at);
  filter.frequency.exponentialRampToValueAtTime(Math.max(700, pitch * 1.5), end);

  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, at);
  envelope.gain.linearRampToValueAtTime(0.5 * level, at + 0.01);
  if (hold > 0) envelope.gain.exponentialRampToValueAtTime(0.3 * level, at + hold);
  envelope.gain.exponentialRampToValueAtTime(0.001, end);

  osc.connect(filter).connect(envelope).connect(out);
  osc.start(at);
  osc.stop(end);
  return osc;
}
