import { useState } from 'react';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState, Language } from '../../shared/types.js';

export function BombDefusalController({
  prompt,
  lang,
  onInput,
}: {
  prompt: ControllerPromptState;
  lang: Language;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const [pin, setPin] = useState('');
  const [freq, setFreq] = useState(50);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
      {prompt.promptText && (
        <div className="nx-card" style={{ padding: 12, borderColor: '#f59e0b', background: 'rgba(245,158,11,0.12)' }}>
          <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#fbbf24' }}>MANUAL DEL EQUIPO</div>
          <div style={{ fontWeight: 700, marginTop: 4 }}>{prompt.promptText[lang]}</div>
        </div>
      )}

      <div className="nx-card" style={{ padding: 12 }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8 }}>Cables</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8 }}>
          {[
            { id: 'cyan', hex: '#22d3ee' },
            { id: 'rose', hex: '#f43f5e' },
            { id: 'amber', hex: '#f59e0b' },
            { id: 'violet', hex: '#a855f7' },
          ].map((w) => (
            <button
              key={w.id}
              type="button"
              className="nx-btn"
              style={{ background: w.hex, color: '#030712', fontWeight: 800, padding: '12px 4px' }}
              onClick={() => onInput({ kind: 'puzzle_action', actionType: 'cut', payload: { moduleId: 'wires', value: w.id } })}
            >
              {w.id.toUpperCase()}
            </button>
          ))}
        </div>
      </div>

      <div className="nx-card" style={{ padding: 12 }}>
        <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 8 }}>PIN ({pin || '---'})</div>
        <div style={{ display: 'flex', gap: 8 }}>
          <input
            type="text"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            onChange={(e) => setPin(e.target.value)}
            placeholder="842"
            style={{
              flex: 1,
              padding: '10px 12px',
              borderRadius: 10,
              background: '#080d1d',
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff',
              fontSize: '1.1rem',
            }}
          />
          <button
            type="button"
            className="nx-btn nx-btn-primary"
            onClick={() => {
              onInput({ kind: 'puzzle_action', actionType: 'pin', payload: { moduleId: 'keypad', value: pin } });
              setPin('');
            }}
          >
            OK
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <div className="nx-card" style={{ padding: 10 }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: 6 }}>Switch</div>
          <div style={{ display: 'flex', gap: 6 }}>
            {['alpha', 'gamma'].map((sw) => (
              <button
                key={sw}
                type="button"
                className="nx-btn"
                style={{ flex: 1, padding: '8px 4px', fontSize: '0.78rem' }}
                onClick={() =>
                  onInput({ kind: 'puzzle_action', actionType: 'switch', payload: { moduleId: 'switch', value: sw } })
                }
              >
                {sw.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        <div className="nx-card" style={{ padding: 10 }}>
          <div style={{ fontSize: '0.76rem', fontWeight: 700, marginBottom: 4 }}>Freq: {freq}Hz</div>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input
              type="range"
              min={40}
              max={80}
              step={10}
              value={freq}
              onChange={(e) => setFreq(Number(e.target.value))}
              style={{ width: '100%' }}
            />
            <button
              type="button"
              className="nx-btn nx-btn-cyan"
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
              onClick={() =>
                onInput({
                  kind: 'puzzle_action',
                  actionType: 'freq',
                  payload: { moduleId: 'freq', value: `${freq}Hz` },
                })
              }
            >
              Set
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export function MysteryConsoleController({
  prompt,
  lang,
  onInput,
}: {
  prompt: ControllerPromptState;
  lang: Language;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const [code, setCode] = useState('');

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, justifyContent: 'center' }}>
      {prompt.promptText && (
        <div className="nx-card" style={{ padding: 14, borderColor: '#2dd4bf' }}>
          <div style={{ fontSize: '0.74rem', color: '#2dd4bf', fontWeight: 700 }}>PISTA / CLUE</div>
          <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 4 }}>{prompt.promptText[lang]}</div>
        </div>
      )}
      <div className="nx-card" style={{ padding: 14, textAlign: 'center' }}>
        <div style={{ fontSize: '2rem', fontWeight: 800, letterSpacing: '0.25em', minHeight: 44 }}>
          {code || '___'}
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', 'OK'].map((k) => (
          <button
            key={k}
            type="button"
            className={`nx-btn ${k === 'OK' ? 'nx-btn-primary' : k === 'C' ? 'nx-btn-danger' : ''}`}
            style={{ padding: '16px 8px', fontSize: '1.2rem', fontWeight: 800 }}
            onClick={() => {
              if (k === 'C') setCode('');
              else if (k === 'OK') {
                onInput({ kind: 'text', text: code });
                setCode('');
              } else if (code.length < 4) {
                setCode((prev) => prev + k);
              }
            }}
          >
            {k}
          </button>
        ))}
      </div>
    </div>
  );
}

export function CoopPuzzleController({
  prompt,
  onInput,
}: {
  prompt: ControllerPromptState;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const tiles = (prompt.customData?.tiles as Array<{ row: number; col: number; shape: string; rot: number; mine: boolean }>) ?? [];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1, justifyContent: 'center', alignItems: 'center' }}>
      <div style={{ fontSize: '0.88rem', color: 'var(--nx-text-muted)' }}>
        Toca las fichas para rotar los conductos (resaltadas = asignadas a ti)
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, width: '100%', maxWidth: 320 }}>
        {tiles.map((tile) => (
          <button
            key={`${tile.row}-${tile.col}`}
            type="button"
            className="nx-card"
            onClick={() =>
              onInput({
                kind: 'puzzle_action',
                actionType: 'rotate',
                payload: { row: tile.row, col: tile.col },
              })
            }
            style={{
              aspectRatio: '1',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              borderColor: tile.mine ? '#22d3ee' : 'rgba(255,255,255,0.14)',
              background: tile.mine ? 'rgba(34,211,238,0.14)' : 'rgba(15,23,42,0.85)',
            }}
          >
            <svg width="46" height="46" viewBox="0 0 40 40" style={{ transform: `rotate(${tile.rot * 90}deg)` }}>
              {tile.shape === 'straight' ? (
                <line x1="2" y1="20" x2="38" y2="20" stroke={tile.mine ? '#22d3ee' : '#a855f7'} strokeWidth="8" strokeLinecap="round" />
              ) : (
                <path d="M 20 2 L 20 20 L 38 20" fill="none" stroke={tile.mine ? '#22d3ee' : '#a855f7'} strokeWidth="8" strokeLinecap="round" strokeLinejoin="round" />
              )}
            </svg>
          </button>
        ))}
      </div>
    </div>
  );
}
