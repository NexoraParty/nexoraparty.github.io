import { Maximize2, Volume2, VolumeX, X } from 'lucide-react';
import { t } from '../../shared/localization.js';
import type { Language } from '../../shared/types.js';
import { NativeDialog } from './NativeDialog.js';

export interface AppSettings {
  lang: Language;
  volume: number;
  muted: boolean;
  reducedMotion: boolean;
  highContrast: boolean;
  controlSize: 'compact' | 'normal' | 'large';
}

export function SettingsModal({
  open,
  onClose,
  settings,
  onChange,
}: {
  open: boolean;
  onClose: () => void;
  settings: AppSettings;
  onChange: (next: AppSettings) => void;
}) {
  const { lang } = settings;

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      void document.documentElement.requestFullscreen().catch(() => {});
    } else {
      void document.exitFullscreen().catch(() => {});
    }
  };

  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="nx-settings-title" maxWidth={480}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
        <h1 id="nx-settings-title" style={{ fontSize: '1.25rem' }}>
          {t(lang, 'settingsTitle')}
        </h1>
        <button type="button" className="nx-btn" onClick={onClose} aria-label={t(lang, 'close')} style={{ padding: 8 }}>
          <X size={18} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <label htmlFor="nx-lang-select" style={{ fontWeight: 600 }}>
            {t(lang, 'languageLabel')}
          </label>
          <select
            id="nx-lang-select"
            value={settings.lang}
            onChange={(e) => onChange({ ...settings, lang: e.target.value as Language })}
            style={{
              background: '#0b1024',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 10,
              padding: '8px 12px',
            }}
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
        </div>

        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <label htmlFor="nx-vol-range" style={{ fontWeight: 600 }}>
              {t(lang, 'volumeLabel')}
            </label>
            <button
              type="button"
              className="nx-btn"
              style={{ padding: '4px 10px', fontSize: '0.8rem' }}
              onClick={() => onChange({ ...settings, muted: !settings.muted })}
            >
              {settings.muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
              {settings.muted ? 'OFF' : `${Math.round(settings.volume * 100)}%`}
            </button>
          </div>
          <input
            id="nx-vol-range"
            type="range"
            min={0}
            max={1}
            step={0.05}
            value={settings.volume}
            onChange={(e) => onChange({ ...settings, volume: Number(e.target.value), muted: false })}
            style={{ width: '100%', accentColor: '#22d3ee' }}
          />
        </div>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
          <span style={{ fontWeight: 600 }}>{t(lang, 'reducedMotion')}</span>
          <input
            type="checkbox"
            checked={settings.reducedMotion}
            onChange={(e) => onChange({ ...settings, reducedMotion: e.target.checked })}
            style={{ width: 20, height: 20, accentColor: '#6366f1' }}
          />
        </label>

        <label style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer' }}>
          <span style={{ fontWeight: 600 }}>{t(lang, 'highContrast')}</span>
          <input
            type="checkbox"
            checked={settings.highContrast}
            onChange={(e) => onChange({ ...settings, highContrast: e.target.checked })}
            style={{ width: 20, height: 20, accentColor: '#22d3ee' }}
          />
        </label>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
          <label htmlFor="nx-ctrl-size" style={{ fontWeight: 600 }}>
            {t(lang, 'controlSize')}
          </label>
          <select
            id="nx-ctrl-size"
            value={settings.controlSize}
            onChange={(e) =>
              onChange({ ...settings, controlSize: e.target.value as AppSettings['controlSize'] })
            }
            style={{
              background: '#0b1024',
              color: '#f8fafc',
              border: '1px solid rgba(255,255,255,0.2)',
              borderRadius: 10,
              padding: '8px 12px',
            }}
          >
            <option value="compact">Compact</option>
            <option value="normal">Normal</option>
            <option value="large">Large</option>
          </select>
        </div>

        <button type="button" className="nx-btn nx-btn-primary" onClick={toggleFullscreen}>
          <Maximize2 size={16} />
          {t(lang, 'fullscreen')}
        </button>
      </div>
    </NativeDialog>
  );
}
