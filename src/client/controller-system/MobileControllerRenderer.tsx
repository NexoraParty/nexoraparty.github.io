import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState, GameDefinition, Language } from '../../shared/types.js';
import { audioManager } from '../audio-manager/AudioManager.js';
import { VirtualJoystick } from './VirtualJoystick.js';
import { DrawingController } from './DrawingController.js';
import { BombDefusalController, CoopPuzzleController, MysteryConsoleController } from './StrategyControllers.js';

export function MobileControllerRenderer({
  game,
  prompt,
  lang,
  playerColor,
  controlSize,
  tiltSteerValue,
  tiltEnabled,
  onInput,
}: {
  game: GameDefinition;
  prompt: ControllerPromptState | null;
  lang: Language;
  playerColor: string;
  controlSize: 'compact' | 'normal' | 'large';
  tiltSteerValue: number;
  tiltEnabled: boolean;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const [textVal, setTextVal] = useState('');
  const [selectedBrushColor, setSelectedBrushColor] = useState('#22d3ee');
  const layout = prompt?.layout ?? game.controllerLayout;
  const joySize = controlSize === 'compact' ? 128 : controlSize === 'large' ? 176 : 150;

  useEffect(() => {
    if (tiltEnabled && layout === 'racing') {
      onInput({ kind: 'move', x: tiltSteerValue, y: 0, source: 'tilt' });
    }
  }, [tiltEnabled, tiltSteerValue, layout, onInput]);

  if (layout === 'racing') {
    const mode = String(prompt?.customData?.mode ?? game.id);
    const item = prompt?.customData?.item as string | null | undefined;
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 14, flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span className="nx-pill">
            {tiltEnabled ? `Inclinación: ${Math.round(tiltSteerValue * 100)}%` : 'Volante táctil'}
          </span>
          {mode === 'kart-chaos' && (
            <button
              type="button"
              className="nx-btn nx-btn-cyan"
              disabled={!item}
              onPointerDown={() => onInput({ kind: 'button', action: 'item', pressed: true })}
            >
              ÍTEM: {item ? item.toUpperCase() : 'VACÍO'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flex: 1 }}>
          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="nx-btn nx-touch-zone"
              style={{ width: 78, height: 110, fontSize: '1.4rem', fontWeight: 800 }}
              onPointerDown={() => onInput({ kind: 'move', x: -1, y: 0 })}
              onPointerUp={() => onInput({ kind: 'move', x: 0, y: 0 })}
              onPointerCancel={() => onInput({ kind: 'move', x: 0, y: 0 })}
            >
              ◀
            </button>
            <button
              type="button"
              className="nx-btn nx-touch-zone"
              style={{ width: 78, height: 110, fontSize: '1.4rem', fontWeight: 800 }}
              onPointerDown={() => onInput({ kind: 'move', x: 1, y: 0 })}
              onPointerUp={() => onInput({ kind: 'move', x: 0, y: 0 })}
              onPointerCancel={() => onInput({ kind: 'move', x: 0, y: 0 })}
            >
              ▶
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10 }}>
            <button
              type="button"
              className="nx-btn nx-btn-danger nx-touch-zone"
              style={{ width: 72, height: 100, fontWeight: 800 }}
              onPointerDown={() => onInput({ kind: 'button', action: 'brake', pressed: true })}
              onPointerUp={() => onInput({ kind: 'button', action: 'brake', pressed: false })}
              onPointerCancel={() => onInput({ kind: 'button', action: 'brake', pressed: false })}
            >
              FRENO
            </button>
            {mode === 'neon-drift' && (
              <button
                type="button"
                className="nx-btn nx-btn-cyan nx-touch-zone"
                style={{ width: 74, height: 100, fontWeight: 800 }}
                onPointerDown={() => onInput({ kind: 'button', action: 'drift', pressed: true })}
                onPointerUp={() => onInput({ kind: 'button', action: 'drift', pressed: false })}
                onPointerCancel={() => onInput({ kind: 'button', action: 'drift', pressed: false })}
              >
                DRIFT
              </button>
            )}
            <button
              type="button"
              className="nx-btn nx-btn-primary nx-touch-zone"
              style={{ width: 84, height: 116, fontWeight: 800 }}
              onPointerDown={() => onInput({ kind: 'button', action: 'throttle', pressed: true })}
              onPointerUp={() => onInput({ kind: 'button', action: 'throttle', pressed: false })}
              onPointerCancel={() => onInput({ kind: 'button', action: 'throttle', pressed: false })}
            >
              GAS
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (layout === 'joystick_buttons' || layout === 'sports_pad') {
    const customBtns = (prompt?.customData?.buttons as string[] | undefined) ??
      (layout === 'sports_pad'
        ? [
            String(prompt?.customData?.primaryAction ?? 'kick'),
            String(prompt?.customData?.secondaryAction ?? 'dash'),
          ]
        : ['attack', 'dash']);

    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 16, flex: 1 }}>
        <VirtualJoystick
          size={joySize}
          accentColor={playerColor}
          onMove={(x, y) => onInput({ kind: 'move', x, y, source: 'touch' })}
        />
        <div style={{ display: 'grid', gridTemplateColumns: customBtns.length > 2 ? '1fr 1fr' : '1fr', gap: 12 }}>
          {customBtns.map((act, idx) => (
            <button
              key={act}
              type="button"
              className={`nx-btn nx-touch-zone ${idx === 0 ? 'nx-btn-primary' : 'nx-btn-cyan'}`}
              style={{
                minWidth: 96,
                minHeight: 74,
                borderRadius: 20,
                fontSize: '0.95rem',
                fontWeight: 800,
                textTransform: 'uppercase',
              }}
              onPointerDown={() => onInput({ kind: 'button', action: act, pressed: true })}
              onPointerUp={() => onInput({ kind: 'button', action: act, pressed: false })}
              onPointerCancel={() => onInput({ kind: 'button', action: act, pressed: false })}
            >
              {act}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (layout === 'trivia_options') {
    const options = prompt?.options ?? [
      { id: '0', label: 'A', color: '#22d3ee' },
      { id: '1', label: 'B', color: '#a855f7' },
      { id: '2', label: 'C', color: '#f59e0b' },
      { id: '3', label: 'D', color: '#f43f5e' },
    ];
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, flex: 1 }}>
        {options.map((opt, idx) => (
          <button
            key={opt.id}
            type="button"
            disabled={prompt?.locked}
            className="nx-card"
            onClick={() => onInput({ kind: 'answer', optionId: opt.id })}
            style={{
              padding: 16,
              borderWidth: 2,
              borderColor: opt.color ?? '#6366f1',
              background: `${opt.color ?? '#6366f1'}22`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              fontSize: '1rem',
              fontWeight: 700,
              opacity: prompt?.locked ? 0.45 : 1,
            }}
          >
            <span style={{ fontSize: '0.78rem', opacity: 0.75 }}>{String.fromCharCode(65 + idx)}</span>
            <span>{opt.label}</span>
          </button>
        ))}
      </div>
    );
  }

  if (layout === 'true_false') {
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, flex: 1 }}>
        <button
          type="button"
          disabled={prompt?.locked}
          className="nx-btn"
          style={{
            background: 'rgba(16, 185, 129, 0.25)',
            borderColor: '#10b981',
            fontSize: '1.25rem',
            fontWeight: 800,
          }}
          onClick={() => onInput({ kind: 'answer', optionId: 'true' })}
        >
          {lang === 'es' ? 'VERDADERO' : 'TRUE'}
        </button>
        <button
          type="button"
          disabled={prompt?.locked}
          className="nx-btn"
          style={{
            background: 'rgba(244, 63, 94, 0.25)',
            borderColor: '#f43f5e',
            fontSize: '1.25rem',
            fontWeight: 800,
          }}
          onClick={() => onInput({ kind: 'answer', optionId: 'false' })}
        >
          {lang === 'es' ? 'FALSO' : 'FALSE'}
        </button>
      </div>
    );
  }

  if (layout === 'word_guess') {
    return (
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (!textVal.trim() || prompt?.locked) return;
          onInput({ kind: 'text', text: textVal.trim() });
          setTextVal('');
        }}
        style={{ display: 'flex', flexDirection: 'column', gap: 14, flex: 1, justifyContent: 'center' }}
      >
        {prompt?.promptText && (
          <div style={{ textAlign: 'center', fontWeight: 700, fontSize: '1.05rem', color: '#22d3ee' }}>
            {prompt.promptText[lang]}
          </div>
        )}
        <input
          type="text"
          disabled={prompt?.locked}
          value={textVal}
          onChange={(e) => setTextVal(e.target.value)}
          placeholder={lang === 'es' ? 'Escribe tu respuesta...' : 'Type your answer...'}
          style={{
            padding: '14px 16px',
            borderRadius: 14,
            background: '#0d1329',
            border: '2px solid rgba(99,102,241,0.5)',
            color: '#ffffff',
            fontSize: '1.15rem',
          }}
        />
        <button type="submit" disabled={prompt?.locked} className="nx-btn nx-btn-primary" style={{ padding: 14 }}>
          <Send size={18} />
          {lang === 'es' ? 'Enviar respuesta' : 'Submit guess'}
        </button>
      </form>
    );
  }

  if (layout === 'drawing_board') {
    return (
      <DrawingController
        secretWord={prompt?.secretWord}
        checkpoints={prompt?.customData?.checkpoints as Array<{ x: number; y: number }> | undefined}
        locked={prompt?.locked}
        onInput={onInput}
      />
    );
  }

  if (layout === 'color_palette') {
    const mode = String(prompt?.customData?.mode ?? game.id);
    if (mode === 'pixel-party') {
      const palette = (prompt?.customData?.palette as string[]) ?? ['#0f172a', '#22d3ee', '#a855f7', '#f43f5e', '#f59e0b', '#10b981'];
      const grid = (prompt?.customData?.grid as number[][]) ?? Array.from({ length: 8 }, () => Array(8).fill(0));
      return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'center', flex: 1 }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {palette.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setSelectedBrushColor(c)}
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 10,
                  background: c,
                  border: selectedBrushColor === c ? '3px solid #fff' : '1px solid rgba(255,255,255,0.25)',
                }}
              />
            ))}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 3, width: '100%', maxWidth: 300 }}>
            {grid.map((row, y) =>
              row.map((val, x) => (
                <button
                  key={`${x}-${y}`}
                  type="button"
                  onClick={() => onInput({ kind: 'pixel_set', x, y, color: selectedBrushColor })}
                  style={{
                    aspectRatio: '1',
                    borderRadius: 4,
                    background: palette[val] ?? '#0f172a',
                    border: '1px solid rgba(255,255,255,0.12)',
                  }}
                />
              ))
            )}
          </div>
        </div>
      );
    }

    const colors = (prompt?.customData?.colors as Array<{ id: string; label: { es: string; en: string }; hex: string }>) ?? [];
    return (
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, flex: 1 }}>
        {colors.map((c) => (
          <button
            key={c.id}
            type="button"
            disabled={prompt?.locked}
            className="nx-btn"
            style={{ background: c.hex, color: '#030712', fontWeight: 800, fontSize: '1.05rem' }}
            onClick={() => onInput({ kind: 'answer', optionId: c.id })}
          >
            {c.label[lang]}
          </button>
        ))}
      </div>
    );
  }

  if (layout === 'rhythm_lanes') {
    const laneColors = ['#22d3ee', '#a855f7', '#f59e0b', '#f43f5e'];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
        {prompt?.promptText && (
          <div style={{ textAlign: 'center', fontWeight: 700, color: '#22d3ee' }}>{prompt.promptText[lang]}</div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 10, flex: 1 }}>
          {laneColors.map((hex, lane) => (
            <button
              key={lane}
              type="button"
              disabled={prompt?.locked}
              className="nx-card nx-touch-zone"
              onPointerDown={() => onInput({ kind: 'rhythm_hit', lane, clientTimeMs: Date.now() })}
              style={{
                background: `${hex}2c`,
                border: `2px solid ${hex}`,
                fontSize: '1.3rem',
                fontWeight: 800,
                opacity: prompt?.locked ? 0.4 : 1,
              }}
            >
              {lane + 1}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (layout === 'drum_kit') {
    const assigned = (prompt?.customData?.assignedPads as string[]) ?? ['kick', 'snare', 'hihat', 'crash'];
    const padStyles: Record<string, { label: string; color: string }> = {
      kick: { label: 'KICK', color: '#f43f5e' },
      snare: { label: 'SNARE', color: '#22d3ee' },
      hihat: { label: 'HI-HAT', color: '#f59e0b' },
      crash: { label: 'CRASH', color: '#a855f7' },
    };
    return (
      <div style={{ display: 'grid', gridTemplateColumns: assigned.length > 1 ? '1fr 1fr' : '1fr', gap: 14, flex: 1 }}>
        {assigned.map((pad) => {
          const info = padStyles[pad] ?? { label: pad.toUpperCase(), color: '#22d3ee' };
          return (
            <button
              key={pad}
              type="button"
              className="nx-card nx-touch-zone"
              onPointerDown={() => {
                audioManager.playSfx(`drum_${pad}`);
                onInput({ kind: 'drum_hit', pad, velocity: 1 });
              }}
              style={{
                background: `${info.color}28`,
                border: `3px solid ${info.color}`,
                fontSize: '1.3rem',
                fontWeight: 800,
                borderRadius: 22,
              }}
            >
              {info.label}
            </button>
          );
        })}
      </div>
    );
  }

  if (layout === 'precision_tap') {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center', flex: 1 }}>
        <button
          type="button"
          disabled={prompt?.locked}
          className="nx-btn nx-btn-primary nx-touch-zone"
          style={{ height: 190, fontSize: '1.5rem', fontWeight: 800, borderRadius: 28 }}
          onPointerDown={() => onInput({ kind: 'button', action: 'drop', pressed: true })}
        >
          {lang === 'es' ? 'SOLTAR BLOQUE' : 'DROP BLOCK'}
        </button>
      </div>
    );
  }

  if (layout === 'memory_grid') {
    const pads = ['#22d3ee', '#a855f7', '#f59e0b', '#10b981'];
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
        {prompt?.promptText && (
          <div style={{ textAlign: 'center', fontWeight: 700, color: '#22d3ee' }}>{prompt.promptText[lang]}</div>
        )}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, flex: 1 }}>
          {pads.map((hex, idx) => (
            <button
              key={idx}
              type="button"
              disabled={prompt?.locked}
              className="nx-card nx-touch-zone"
              style={{
                background: `${hex}33`,
                border: `3px solid ${hex}`,
                borderRadius: 20,
                opacity: prompt?.locked ? 0.45 : 1,
              }}
              onPointerDown={() => onInput({ kind: 'answer', optionId: String(idx) })}
            />
          ))}
        </div>
      </div>
    );
  }

  if (layout === 'bomb_defusal' && prompt) {
    return <BombDefusalController prompt={prompt} lang={lang} onInput={onInput} />;
  }

  if (layout === 'mystery_console' && prompt) {
    return <MysteryConsoleController prompt={prompt} lang={lang} onInput={onInput} />;
  }

  if (layout === 'puzzle_coop' && prompt) {
    return <CoopPuzzleController prompt={prompt} onInput={onInput} />;
  }

  return null;
}
