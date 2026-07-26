// src/lib/systemSound.ts

import type { UserPreferences } from '@/types/domain';

export type SystemSound = UserPreferences['systemSound'];

type BrowserAudioContext = typeof AudioContext;

type WindowWithWebkitAudio = typeof window & {
  webkitAudioContext?: BrowserAudioContext;
};

let sharedContext: AudioContext | null = null;
let unlockListenersRegistered = false;

const getAudioContextClass = (): BrowserAudioContext | null => {
  if (typeof window === 'undefined') return null;
  return window.AudioContext ?? (window as WindowWithWebkitAudio).webkitAudioContext ?? null;
};

const getSharedAudioContext = () => {
  if (typeof window === 'undefined') return null;
  if (sharedContext && sharedContext.state !== 'closed') return sharedContext;

  const AudioContextClass = getAudioContextClass();
  if (!AudioContextClass) return null;

  sharedContext = new AudioContextClass();
  return sharedContext;
};

const playBeep = (context: AudioContext, frequency: number, startAt: number, duration: number, type: OscillatorType, volume: number) => {
  const oscillator = context.createOscillator();
  const gain = context.createGain();

  oscillator.type = type;
  oscillator.frequency.setValueAtTime(frequency, startAt);
  gain.gain.setValueAtTime(0.0001, startAt);
  gain.gain.exponentialRampToValueAtTime(volume, startAt + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, startAt + duration);

  oscillator.connect(gain);
  gain.connect(context.destination);
  oscillator.start(startAt);
  oscillator.stop(startAt + duration + 0.02);
};

export async function unlockSystemSound() {
  const context = getSharedAudioContext();
  if (!context || context.state !== 'suspended') return;

  try {
    await context.resume();
  } catch {
    // Browser may still block sound until the next real user gesture.
  }
}

export function registerSystemSoundUnlock() {
  if (typeof window === 'undefined' || unlockListenersRegistered) return;
  unlockListenersRegistered = true;

  const unlock = () => void unlockSystemSound();

  window.addEventListener('pointerdown', unlock, { passive: true });
  window.addEventListener('keydown', unlock);
  window.addEventListener('touchstart', unlock, { passive: true });
}

export async function playSystemSound(sound: SystemSound) {
  if (sound === 'off') return;

  const context = getSharedAudioContext();
  if (!context) return;

  try {
    if (context.state === 'suspended') {
      await context.resume();
    }

    if (context.state !== 'running') return;

    const now = context.currentTime;

    if (sound === 'soft') {
      playBeep(context, 660, now, 0.12, 'sine', 0.05);
      playBeep(context, 880, now + 0.1, 0.16, 'sine', 0.04);
    } else {
      playBeep(context, 523.25, now, 0.1, 'triangle', 0.07);
      playBeep(context, 659.25, now + 0.11, 0.1, 'triangle', 0.07);
      playBeep(context, 783.99, now + 0.22, 0.16, 'triangle', 0.06);
    }
  } catch {
    // Keep notifications working even if the browser refuses audio playback.
  }
}
