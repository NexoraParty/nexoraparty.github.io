import type { HapticEvent } from '../../shared/types.js';

export interface SensorCapabilitiesReport {
  hasOrientation: boolean;
  hasMotion: boolean;
  hasVibration: boolean;
  hasWakeLock: boolean;
  requiresPermission: boolean;
}

export function detectSensorCapabilities(): SensorCapabilitiesReport {
  const hasOrientation = typeof window !== 'undefined' && 'DeviceOrientationEvent' in window;
  const hasMotion = typeof window !== 'undefined' && 'DeviceMotionEvent' in window;
  const hasVibration = typeof navigator !== 'undefined' && 'vibrate' in navigator;
  const hasWakeLock = typeof navigator !== 'undefined' && 'wakeLock' in navigator;

  const DOE = typeof window !== 'undefined' ? (window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> }) : undefined;
  const requiresPermission = typeof DOE?.requestPermission === 'function';

  return {
    hasOrientation,
    hasMotion,
    hasVibration,
    hasWakeLock,
    requiresPermission,
  };
}

export async function requestMotionAndOrientationPermission(): Promise<boolean> {
  try {
    const DOE = window.DeviceOrientationEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DOE?.requestPermission === 'function') {
      const res = await DOE.requestPermission();
      if (res !== 'granted') return false;
    }
    const DME = window.DeviceMotionEvent as unknown as { requestPermission?: () => Promise<string> };
    if (typeof DME?.requestPermission === 'function') {
      const res = await DME.requestPermission();
      if (res !== 'granted') return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function triggerHaptic(pattern: HapticEvent['pattern']): void {
  if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
  try {
    switch (pattern) {
      case 'tap':
        navigator.vibrate(18);
        break;
      case 'score':
        navigator.vibrate([25, 35, 45]);
        break;
      case 'hit':
        navigator.vibrate([70, 30, 50]);
        break;
      case 'error':
        navigator.vibrate([90, 40, 90]);
        break;
      case 'victory':
        navigator.vibrate([40, 40, 40, 40, 120]);
        break;
    }
  } catch {
    // ignore unsupported device/browser block
  }
}

export class WakeLockController {
  private sentinel: WakeLockSentinel | null = null;

  async acquire(): Promise<void> {
    if (typeof navigator === 'undefined' || !('wakeLock' in navigator)) return;
    try {
      this.sentinel = await navigator.wakeLock.request('screen');
    } catch {
      // battery saver or browser restriction — gracefully degrade
    }
  }

  async release(): Promise<void> {
    try {
      await this.sentinel?.release();
      this.sentinel = null;
    } catch {
      // ignore
    }
  }
}
