export interface GameControlPreferences {
  scheme: 'modern' | 'arcade' | 'minimal';
  joystickMode: 'fixed' | 'floating';
  deadzone: number;
  sensitivity: number;
  scale: number;
  opacity: number;
  preferSensors: boolean;
  imuSensitivity: number;
  swingThreshold: number;
  offsets: Record<string, { dx: number; dy: number }>;
}

export function getDefaultControlPreferences(
  sizePreset: 'compact' | 'normal' | 'large' = 'normal'
): GameControlPreferences {
  const scale = sizePreset === 'compact' ? 0.85 : sizePreset === 'large' ? 1.2 : 1.0;
  return {
    scheme: 'modern',
    joystickMode: 'fixed',
    deadzone: 0.12,
    sensitivity: 1.0,
    scale,
    opacity: 0.92,
    preferSensors: true,
    imuSensitivity: 1.2,
    swingThreshold: 7.5,
    offsets: {},
  };
}

export function loadControlPreferences(
  gameId: string,
  sizePreset: 'compact' | 'normal' | 'large' = 'normal'
): GameControlPreferences {
  const defaults = getDefaultControlPreferences(sizePreset);
  try {
    const raw = localStorage.getItem(`nexora_ctrl_${gameId}`);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameControlPreferences>;
    return {
      ...defaults,
      ...parsed,
      offsets: parsed.offsets ?? {},
    };
  } catch {
    return defaults;
  }
}

export function saveControlPreferences(gameId: string, prefs: GameControlPreferences): void {
  try {
    localStorage.setItem(`nexora_ctrl_${gameId}`, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function resetControlPreferences(
  gameId: string,
  sizePreset: 'compact' | 'normal' | 'large' = 'normal'
): GameControlPreferences {
  const defaults = getDefaultControlPreferences(sizePreset);
  try {
    localStorage.removeItem(`nexora_ctrl_${gameId}`);
  } catch {
    // ignore
  }
  return defaults;
}
