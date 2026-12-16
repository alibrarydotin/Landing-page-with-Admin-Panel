import { NewOrderBellSound } from '../types/oms';

export const NEW_ORDER_BELL_OPTIONS: Array<{
  id: NewOrderBellSound;
  label: string;
  hint: string;
}> = [
  {
    id: 'cafe-bell',
    label: 'Café Desk Bell',
    hint: 'Warm metallic service ring',
  },
  {
    id: 'dual-chime',
    label: 'Crisp Dual Chime',
    hint: 'Clean rising double tone',
  },
  {
    id: 'counter-ping',
    label: 'Royal Counter Ping',
    hint: '3-note welcoming sparkle',
  },
  {
    id: 'kitchen-ding',
    label: 'Urgent Kitchen Ding',
    hint: 'Lively double-tap alert',
  },
];

function createAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

export function normalizeBellVolumePercent(raw?: number): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 80;
  return Math.max(0, Math.min(100, Math.round(raw)));
}

export function playNewOrderBell(
  soundId: NewOrderBellSound = 'dual-chime',
  volumePercent = 80
): void {
  const normalizedVol = normalizeBellVolumePercent(volumePercent);
  if (normalizedVol <= 0) return;

  const ctx = createAudioContext();
  if (!ctx) return;

  const masterGainValue = Math.max(0.01, (normalizedVol / 100) * 0.24);
  const now = ctx.currentTime;

  const triggerTone = (
    freq: number,
    delay: number,
    duration: number,
    type: OscillatorType = 'sine',
    peakMultiplier = 1
  ) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now + delay);
    const peak = Math.min(0.45, masterGainValue * peakMultiplier);
    gain.gain.setValueAtTime(0.0008, now + delay);
    gain.gain.exponentialRampToValueAtTime(peak, now + delay + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + delay + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + delay);
    osc.stop(now + delay + duration + 0.02);
  };

  if (soundId === 'cafe-bell') {
    // Classic bright service bell with harmonic shimmer
    triggerTone(1318.51, 0, 0.42, 'sine', 1.0);
    triggerTone(2637.02, 0, 0.26, 'triangle', 0.42);
    triggerTone(1567.98, 0.16, 0.45, 'sine', 0.85);
  } else if (soundId === 'counter-ping') {
    // Crisp 3-note uplifting counter chime (C6 - E6 - G6)
    triggerTone(1046.5, 0, 0.2, 'sine', 0.9);
    triggerTone(1318.51, 0.11, 0.22, 'sine', 0.95);
    triggerTone(1567.98, 0.22, 0.36, 'triangle', 1.0);
  } else if (soundId === 'kitchen-ding') {
    // High-attention lively double-tap ring for busy rushes
    triggerTone(1567.98, 0, 0.16, 'triangle', 1.0);
    triggerTone(1975.53, 0.06, 0.16, 'sine', 0.8);
    triggerTone(1567.98, 0.22, 0.18, 'triangle', 1.0);
    triggerTone(2093.0, 0.28, 0.32, 'sine', 0.95);
  } else {
    // 'dual-chime' default: clean two-note hospitality alert (A5 -> D6)
    triggerTone(880, 0, 0.26, 'sine', 0.95);
    triggerTone(1174.66, 0.14, 0.34, 'sine', 1.0);
    triggerTone(1760, 0.14, 0.2, 'triangle', 0.28);
  }

  window.setTimeout(() => {
    void ctx.close().catch(() => {});
  }, 1100);
}

// Gentle, pleasant two-note lock chime played once when an active bill's modify window expires
export function playOrderLockSound(volumePercent = 80): void {
  const normalizedVol = normalizeBellVolumePercent(volumePercent);
  const effectiveVol = normalizedVol > 0 ? Math.max(25, normalizedVol) : 55;
  const ctx = createAudioContext();
  if (!ctx) return;

  const masterPeak = (effectiveVol / 100) * 0.16;
  const now = ctx.currentTime;

  const notes: Array<{ freq: number; delay: number; dur: number; type: OscillatorType }> = [
    { freq: 783.99, delay: 0, dur: 0.14, type: 'sine' }, // G5 soft click
    { freq: 587.33, delay: 0.11, dur: 0.24, type: 'triangle' }, // D5 warm settle
  ];

  notes.forEach((n) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = n.type;
    osc.frequency.setValueAtTime(n.freq, now + n.delay);
    gain.gain.setValueAtTime(0.0008, now + n.delay);
    gain.gain.exponentialRampToValueAtTime(masterPeak, now + n.delay + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + n.delay + n.dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now + n.delay);
    osc.stop(now + n.delay + n.dur + 0.02);
  });

  window.setTimeout(() => {
    void ctx.close().catch(() => {});
  }, 700);
}
