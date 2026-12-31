import { useState } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { t } from '../../shared/localization.js';
import type { AppSettings } from '../components/SettingsModal.js';
import { HostApp } from './HostApp.js';

export function SimulatorApp({
  settings,
  onSettingsChange,
}: {
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
}) {
  const { lang } = settings;
  const [roomCode, setRoomCode] = useState<string>('');
  const [virtualPhones, setVirtualPhones] = useState<number[]>([1, 2]);

  const addPhone = () => {
    if (virtualPhones.length >= 4) return;
    setVirtualPhones((prev) => [...prev, (prev[prev.length - 1] ?? 0) + 1]);
  };

  const removePhone = (id: number) => {
    setVirtualPhones((prev) => prev.filter((p) => p !== id));
  };

  return (
    <div style={{ minHeight: '100vh', display: 'flex', flexDirection: 'column', gap: 12, padding: 14 }}>
      <div
        className="nx-card"
        style={{ padding: '10px 16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <a href="#/" className="nx-btn" style={{ textDecoration: 'none', padding: '7px 12px' }}>
            <ArrowLeft size={16} />
            {t(lang, 'backToHome')}
          </a>
          <div>
            <strong>{t(lang, 'simulatorTitle')}</strong>
            <div style={{ fontSize: '0.78rem', color: 'var(--nx-text-muted)' }}>{t(lang, 'simulatorDesc')}</div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          {roomCode && <span className="nx-pill">Sala activa: {roomCode}</span>}
          <button
            type="button"
            disabled={virtualPhones.length >= 4}
            className="nx-btn nx-btn-primary"
            onClick={addPhone}
          >
            <Plus size={16} />
            {t(lang, 'addSimPlayer')} ({virtualPhones.length}/4)
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1.35fr 1fr', gap: 14, flex: 1 }}>
        <div className="nx-card" style={{ overflow: 'auto', maxHeight: '86vh' }}>
          <HostApp
            settings={settings}
            onSettingsChange={onSettingsChange}
            embedded
            onRoomCodeReady={(code) => setRoomCode(code)}
          />
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: virtualPhones.length > 1 ? '1fr 1fr' : '1fr',
            gap: 10,
            maxHeight: '86vh',
          }}
        >
          {virtualPhones.map((id, idx) => (
            <div
              key={id}
              className="nx-card"
              style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden', minHeight: 370 }}
            >
              <div
                style={{
                  padding: '6px 10px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  borderBottom: '1px solid rgba(255,255,255,0.1)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                }}
              >
                <span>Smartphone #{idx + 1}</span>
                <button
                  type="button"
                  className="nx-btn nx-btn-danger"
                  style={{ padding: '3px 7px' }}
                  onClick={() => removePhone(id)}
                >
                  <Trash2 size={12} />
                </button>
              </div>
              <iframe
                title={`Virtual Phone ${idx + 1}`}
                src={roomCode ? `#/join/${roomCode}` : '#/join'}
                style={{ border: 'none', width: '100%', flex: 1, background: '#070913' }}
              />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
