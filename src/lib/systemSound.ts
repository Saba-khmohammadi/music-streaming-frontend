// src/lib/systemSound.ts

import type { UserPreferences } from '@/types/domain';

export type SystemSound = UserPreferences['systemSound'];

type BrowserAudioContext = typeof AudioContext;

const getAudioContextClass = (): BrowserAudioContext | null => {
  if (typeof window === 'undefined') return null;
  return window.AudioContext ?? (window as typeof window & { webkitAudioContext?: BrowserAudioContext }).webkitAudioContext ?? null;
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

export async function playSystemSound(sound: SystemSound) {
  if (sound === 'off') return;

  const AudioContextClass = getAudioContextClass();
  if (!AudioContextClass) return;

  const context = new AudioContextClass();

  try {
    if (context.state === 'suspended') {
      await context.resume();
    }

    const now = context.currentTime;

    if (sound === 'soft') {
      playBeep(context, 660, now, 0.12, 'sine', 0.05);
      playBeep(context, 880, now + 0.1, 0.16, 'sine', 0.04);
    } else {
      playBeep(context, 523.25, now, 0.1, 'triangle', 0.07);
      playBeep(context, 659.25, now + 0.11, 0.1, 'triangle', 0.07);
      playBeep(context, 783.99, now + 0.22, 0.16, 'triangle', 0.06);
    }

    window.setTimeout(() => void context.close().catch(() => {}), 700);
  } catch {
    void context.close().catch(() => {});
  }
}