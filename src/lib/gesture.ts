// Pure gesture detector for face-gesture page turning. Fed with per-frame
// measurements from MediaPipe; emits 'next' / 'prev'. Calibrates a neutral
// baseline first, needs a return to neutral between triggers, and enforces a
// cooldown so a single movement never turns two pages.

import type { FaceGestureKind } from '../db/types';
import type { TurnAction } from './keys';

export interface FaceSample {
  yaw: number;      // degrees, + = head turned to the user's right (after mirroring)
  pitch: number;    // degrees, + = head tilted down
  jawOpen: number;  // 0..1 blendshape
  pucker: number;   // 0..1 blendshape
}

export interface DetectorOptions {
  gesture: FaceGestureKind;
  sensitivity: number;   // 0..1
  cooldownMs: number;
  invert: boolean;
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * Math.max(0, Math.min(1, t));
const CALIBRATION_FRAMES = 10;

export function thresholdFor(gesture: FaceGestureKind, sensitivity: number) {
  switch (gesture) {
    case 'turn': return lerp(28, 8, sensitivity);
    case 'nod': return lerp(22, 6, sensitivity);
    case 'mouth': return lerp(0.6, 0.2, sensitivity);
  }
}

export class GestureDetector {
  private base: FaceSample | null = null;
  private calib: FaceSample[] = [];
  private armed = true;
  private lastFire = -Infinity;

  constructor(private opts: DetectorOptions) {}

  setOptions(opts: DetectorOptions) { this.opts = opts; }

  get calibrated() { return this.base !== null; }

  reset() { this.base = null; this.calib = []; this.armed = true; }

  /** Returns [signedSignalForNext, signedSignalForPrev] relative to baseline. */
  private signals(s: FaceSample): { next: number; prev: number } {
    const b = this.base!;
    switch (this.opts.gesture) {
      case 'turn': { const d = s.yaw - b.yaw; return { next: d, prev: -d }; }
      case 'nod': { const d = s.pitch - b.pitch; return { next: d, prev: -d }; }
      case 'mouth': return { next: s.jawOpen - b.jawOpen, prev: s.pucker - b.pucker };
    }
  }

  feed(s: FaceSample, now: number): TurnAction | null {
    if (!this.base) {
      this.calib.push(s);
      if (this.calib.length >= CALIBRATION_FRAMES) {
        const avg = (k: keyof FaceSample) => this.calib.reduce((a, c) => a + c[k], 0) / this.calib.length;
        this.base = { yaw: avg('yaw'), pitch: avg('pitch'), jawOpen: avg('jawOpen'), pucker: avg('pucker') };
      }
      return null;
    }
    const th = thresholdFor(this.opts.gesture, this.opts.sensitivity);
    const { next, prev } = this.signals(s);
    const peak = Math.max(next, prev);

    if (!this.armed) {
      if (peak < th * 0.4) this.armed = true; // back to neutral
      return null;
    }
    if (now - this.lastFire < this.opts.cooldownMs) return null;
    let action: TurnAction | null = null;
    if (next >= th && next >= prev) action = 'next';
    else if (prev >= th) action = 'prev';
    if (!action) return null;
    this.armed = false;
    this.lastFire = now;
    if (this.opts.invert) action = action === 'next' ? 'prev' : 'next';
    return action;
  }
}

/** Extract yaw/pitch (degrees) from MediaPipe's column-major 4x4 facial transformation matrix. */
export function anglesFromMatrix(m: ArrayLike<number>) {
  const r02 = m[8], r12 = m[9], r22 = m[10];
  const yaw = (Math.atan2(r02, r22) * 180) / Math.PI;
  const pitch = (Math.asin(Math.max(-1, Math.min(1, -r12))) * 180) / Math.PI;
  return { yaw, pitch };
}
