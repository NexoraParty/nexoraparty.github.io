import { RotateCcw, Sliders, X } from 'lucide-react';
import { t } from '../../shared/localization.js';
import type { Language } from '../../shared/types.js';
import { NativeDialog } from '../components/NativeDialog.js';
import type { GameControlPreferences } from './ControlPreferences.js';

export function ControlCustomizerModal({
  open,
  onClose,
  lang,
  prefs,
  editLayoutMode,
  onToggleEditLayout,
  onChange,
  onReset,
}: {
  open: boolean;
  onClose: () => void;
  lang: Language;
  prefs: GameControlPreferences;
  editLayoutMode: boolean;
  onToggleEditLayout: () => void;
  onChange: (next: GameControlPreferences) => void;
  onReset: () => void;
}) {
  return (
    <NativeDialog open={open} onClose={onClose} labelledBy="nx-ctrl-cust-title" maxWidth={460}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Sliders size={18} color="#22d3ee" />
          <h1 id="nx-ctrl-cust-title" style={{ fontSize: '1.16rem' }}>
            {t(lang, 'customizeControls')}
          </h1>
        </div>
        <button type="button" className="nx-btn" onClick={onClose} style={{ padding: 7 }} aria-label={t(lang, 'close')}>
          <X size={17} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--nx-text-muted)', marginBottom: 6 }}>
            {t(lang, 'controlSchemeLabel')}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {(['modern', 'arcade', 'minimal'] as const).map((sc) => (
              <button
                key={sc}
                type="button"
                className={`nx-btn ${prefs.scheme === sc ? 'nx-btn-primary' : ''}`}
                style={{ flex: 1, padding: '7px 8px', fontSize: '0.8rem', textTransform: 'capitalize' }}
                onClick={() => onChange({ ...prefs, scheme: sc })}
              >
                {sc}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div style={{ fontSize: '0.8rem', color: 'var(--nx-text-muted)', marginBottom: 6 }}>
            {t(lang, 'joystickMode')}
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            <button
              type="button"
              className={`nx-btn ${prefs.joystickMode === 'fixed' ? 'nx-btn-cyan' : ''}`}
              style={{ flex: 1, padding: '7px 8px', fontSize: '0.82rem' }}
              onClick={() => onChange({ ...prefs, joystickMode: 'fixed' })}
            >
              {t(lang, 'joystickFixed')}
            </button>
            <button
              type="button"
              className={`nx-btn ${prefs.joystickMode === 'floating' ? 'nx-btn-cyan' : ''}`}
              style={{ flex: 1, padding: '7px 8px', fontSize: '0.82rem' }}
              onClick={() => onChange({ ...prefs, joystickMode: 'floating' })}
            >
              {t(lang, 'joystickFloating')}
            </button>
          </div>
        </div>

        <label style={{ fontSize: '0.82rem' }}>
          {t(lang, 'controlSize')}: {Math.round(prefs.scale * 100)}%
          <input
            type="range"
            min={0.75}
            max={1.35}
            step={0.05}
            value={prefs.scale}
            onChange={(e) => onChange({ ...prefs, scale: Number(e.target.value) })}
            style={{ width: '100%', accentColor: '#22d3ee' }}
          />
        </label>

        <label style={{ fontSize: '0.82rem' }}>
          {t(lang, 'opacityLabel')}: {Math.round(prefs.opacity * 100)}%
          <input
            type="range"
            min={0.4}
            max={1}
            step={0.05}
            value={prefs.opacity}
            onChange={(e) => onChange({ ...prefs, opacity: Number(e.target.value) })}
            style={{ width: '100%', accentColor: '#6366f1' }}
          />
        </label>

        <label style={{ fontSize: '0.82rem' }}>
          {t(lang, 'deadzoneLabel')}: {Math.round(prefs.deadzone * 100)}%
          <input
            type="range"
            min={0.04}
            max={0.32}
            step={0.02}
            value={prefs.deadzone}
            onChange={(e) => onChange({ ...prefs, deadzone: Number(e.target.value) })}
            style={{ width: '100%', accentColor: '#a855f7' }}
          />
        </label>

        <label style={{ fontSize: '0.82rem' }}>
          {t(lang, 'sensitivityLabel')}: {prefs.sensitivity.toFixed(2)}x
          <input
            type="range"
            min={0.6}
            max={1.8}
            step={0.1}
            value={prefs.sensitivity}
            onChange={(e) => onChange({ ...prefs, sensitivity: Number(e.target.value) })}
            style={{ width: '100%', accentColor: '#10b981' }}
          />
        </label>

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button
            type="button"
            className={`nx-btn ${editLayoutMode ? 'nx-btn-cyan' : 'nx-btn-primary'}`}
            style={{ flex: 1 }}
            onClick={() => {
              onToggleEditLayout();
              onClose();
            }}
          >
            {editLayoutMode
              ? lang === 'es'
                ? 'Terminar de mover botones'
                : 'Done moving buttons'
              : lang === 'es'
              ? 'Mover botones en pantalla'
              : 'Reposition controls'}
          </button>
          <button type="button" className="nx-btn nx-btn-danger" onClick={onReset}>
            <RotateCcw size={15} />
            {t(lang, 'resetControls')}
          </button>
        </div>
      </div>
    </NativeDialog>
  );
}
