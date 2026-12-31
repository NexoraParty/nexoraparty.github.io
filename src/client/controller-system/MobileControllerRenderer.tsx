import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Crosshair,
  Flame,
  Gauge,
  Hand,
  Mic,
  MicOff,
  Rocket,
  Send,
  Shield,
  Smartphone,
  Sparkles,
  Swords,
  Trophy,
  Zap,
} from 'lucide-react';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import { t } from '../../shared/localization.js';
import type { ControllerPromptState, GameDefinition, Language } from '../../shared/types.js';
import { audioManager } from '../audio-manager/AudioManager.js';
import { MicrophonePeakDetector } from '../sensor-manager/MicrophoneSensor.js';
import { detectSensorCapabilities } from '../sensor-manager/SensorManager.js';
import type { GameControlPreferences } from './ControlPreferences.js';
import { DrawingController } from './DrawingController.js';
import { BombDefusalController, CoopPuzzleController, MysteryConsoleController } from './StrategyControllers.js';
import { TableTennisMotionController } from './TableTennisMotionController.js';
import { VirtualJoystick } from './VirtualJoystick.js';

function getActionMeta(action: string): { label: string; icon: ReactNode; color: string } {
  switch (action) {
    case 'attack':
      return { label: 'ATAQUE', icon: <Swords size={20} />, color: '#f43f5e' };
    case 'dash':
    case 'sprint':
      return { label: action.toUpperCase(), icon: <Zap size={20} />, color: '#22d3ee' };
    case 'shield':
      return { label: 'ESCUDO', icon: <Shield size={20} />, color: '#38bdf8' };
    case 'jump':
      return { label: 'SALTAR', icon: <Rocket size={20} />, color: '#10b981' };
    case 'kick':
      return { label: 'PATEAR', icon: <Trophy size={20} />, color: '#22c55e' };
    case 'shoot':
      return { label: 'TIRO', icon: <Crosshair size={20} />, color: '#f97316' };
    case 'block':
      return { label: 'TAPÓN', icon: <Shield size={20} />, color: '#fbbf24' };
    case 'spike':
      return { label: 'REMATE', icon: <Flame size={20} />, color: '#f43f5e' };
    case 'bump':
      return { label: 'EMPUJAR', icon: <Hand size={20} />, color: '#a855f7' };
    case 'up':
      return { label: 'SUBIR', icon: <ArrowUp size={20} />, color: '#34d399' };
    case 'down':
      return { label: 'BAJAR', icon: <ArrowDown size={20} />, color: '#34d399' };
    default:
      return { label: action.toUpperCase(), icon: <Sparkles size={20} />, color: '#6366f1' };
  }
}

function DraggableSlot({
  slotId,
  prefs,
  editLayout,
  onUpdateOffset,
  children,
}: {
  slotId: string;
  prefs: GameControlPreferences;
  editLayout: boolean;
  onUpdateOffset: (id: string, dx: number, dy: number) => void;
  children: ReactNode;
}) {
  const offset = prefs.offsets[slotId] ?? { dx: 0, dy: 0 };
  const dragStartRef = useRef<{ px: number; py: number; ox: number; oy: number } | null>(null);

  return (
    <div
      style={{
        transform: `translate(${offset.dx}px, ${offset.dy}px)`,
        outline: editLayout ? '2px dashed #22d3ee' : 'none',
        borderRadius: 18,
        padding: editLayout ? 4 : 0,
        position: 'relative',
      }}
      onPointerDown={(e) => {
        if (!editLayout) return;
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        dragStartRef.current = { px: e.clientX, py: e.clientY, ox: offset.dx, oy: offset.dy };
      }}
      onPointerMove={(e) => {
        if (!editLayout || !dragStartRef.current) return;
        const dx = Math.max(-140, Math.min(140, dragStartRef.current.ox + (e.clientX - dragStartRef.current.px)));
        const dy = Math.max(-140, Math.min(140, dragStartRef.current.oy + (e.clientY - dragStartRef.current.py)));
        onUpdateOffset(slotId, Math.round(dx), Math.round(dy));
      }}
      onPointerUp={() => {
        dragStartRef.current = null;
      }}
    >
      {children}
    </div>
  );
}

export function MobileControllerRenderer({
  game,
  prompt,
  lang,
  playerColor,
  prefs,
  editLayout,
  tiltSteerValue,
  tiltEnabled,
  onToggleTilt,
  onUpdatePrefs,
  onInput,
}: {
  game: GameDefinition;
  prompt: ControllerPromptState | null;
  lang: Language;
  playerColor: string;
  prefs: GameControlPreferences;
  editLayout: boolean;
  tiltSteerValue: number;
  tiltEnabled: boolean;
  onToggleTilt: () => void;
  onUpdatePrefs: (next: GameControlPreferences) => void;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const [textVal, setTextVal] = useState('');
  const [selectedBrushColor, setSelectedBrushColor] = useState('#22d3ee');
  const [pressedBtns, setPressedBtns] = useState<Record<string, boolean>>({});
  const [micActive, setMicActive] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [micMsg, setMicMsg] = useState<string | null>(null);
  const micRef = useRef<MicrophonePeakDetector | null>(null);

  const layout = prompt?.layout ?? game.controllerLayout;
  const joySize = Math.round(148 * prefs.scale);

  const updateOffset = (id: string, dx: number, dy: number) => {
    onUpdatePrefs({
      ...prefs,
      offsets: { ...prefs.offsets, [id]: { dx, dy } },
    });
  };

  useEffect(() => {
    if (tiltEnabled && layout === 'racing') {
      onInput({ kind: 'move', x: +(tiltSteerValue * prefs.imuSensitivity).toFixed(2), y: 0, source: 'tilt' });
    }
  }, [tiltEnabled, tiltSteerValue, prefs.imuSensitivity, layout, onInput]);

  useEffect(() => {
    return () => {
      micRef.current?.stop();
    };
  }, [game.id]);

  const toggleMic = async () => {
    if (micActive) {
      micRef.current?.stop();
      setMicActive(false);
      setMicLevel(0);
      return;
    }
    const detector = new MicrophonePeakDetector();
    micRef.current = detector;
    const ok = await detector.start((lvl, peak) => {
      setMicLevel(lvl);
      if (peak) {
        onInput({ kind: 'mic_level', db: lvl, peak: true });
      }
    });
    if (!ok) {
      setMicMsg(t(lang, 'micUnavailable'));
      setMicActive(false);
    } else {
      setMicMsg(null);
      setMicActive(true);
    }
  };

  // 1. MANDATORY REAL MOTION TABLE TENNIS RACKET
  if (layout === 'racket_motion') {
    return (
      <TableTennisMotionController
        lang={lang}
        playerColor={playerColor}
        prefs={prefs}
        onUpdatePrefs={onUpdatePrefs}
        onInput={onInput}
      />
    );
  }

  // 2. RACING (3D) - Smart hide steering buttons when physical gyro/tilt is active + Nitro & HUD
  if (layout === 'racing') {
    const mode = String(prompt?.customData?.mode ?? game.id);
    const item = prompt?.customData?.item as string | null | undefined;
    const nitro = Number(prompt?.customData?.nitro ?? 0);
    const lap = Number(prompt?.customData?.lap ?? 1);
    const rank = Number(prompt?.customData?.rank ?? 1);
    const caps = detectSensorCapabilities();

    return (
      <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12, flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <span className="nx-pill" style={{ borderColor: '#fbbf24', color: '#fde047' }}>
            {rank}° · L{lap}/3
          </span>
          {caps.hasOrientation && (
            <button
              type="button"
              className={`nx-btn ${tiltEnabled ? 'nx-btn-cyan' : ''}`}
              style={{ padding: '7px 11px', fontSize: '0.78rem' }}
              onClick={onToggleTilt}
            >
              <Smartphone size={14} />
              {tiltEnabled
                ? `${lang === 'es' ? 'Giroscopio' : 'Gyro'}: ${Math.round(tiltSteerValue * 100)}%`
                : t(lang, 'switchToMotion')}
            </button>
          )}
          <button
            type="button"
            disabled={nitro < 45 || editLayout}
            className="nx-btn nx-btn-primary"
            style={{ padding: '7px 12px', fontSize: '0.78rem', opacity: nitro >= 45 ? 1 : 0.45 }}
            onPointerDown={() => onInput({ kind: 'button', action: 'nitro', pressed: true })}
          >
            <Flame size={15} />
            NITRO {nitro}%
          </button>
          {mode === 'kart-chaos' && (
            <button
              type="button"
              disabled={!item || editLayout}
              className="nx-btn nx-btn-cyan"
              style={{ opacity: prefs.opacity }}
              onPointerDown={() => onInput({ kind: 'button', action: 'item', pressed: true })}
            >
              <Zap size={15} />
              ÍTEM: {item ? item.toUpperCase() : 'VACÍO'}
            </button>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flex: 1 }}>
          {!tiltEnabled ? (
            <DraggableSlot slotId="steer" prefs={prefs} editLayout={editLayout} onUpdateOffset={updateOffset}>
              <div style={{ display: 'flex', gap: 10, opacity: prefs.opacity }}>
                <button
                  type="button"
                  disabled={editLayout}
                  className="nx-btn nx-touch-zone"
                  style={{ width: 76 * prefs.scale, height: 106 * prefs.scale, fontSize: '1.4rem', fontWeight: 800 }}
                  onPointerDown={() => onInput({ kind: 'move', x: -1, y: 0 })}
                  onPointerUp={() => onInput({ kind: 'move', x: 0, y: 0 })}
                  onPointerCancel={() => onInput({ kind: 'move', x: 0, y: 0 })}
                >
                  ◀
                </button>
                <button
                  type="button"
                  disabled={editLayout}
                  className="nx-btn nx-touch-zone"
                  style={{ width: 76 * prefs.scale, height: 106 * prefs.scale, fontSize: '1.4rem', fontWeight: 800 }}
                  onPointerDown={() => onInput({ kind: 'move', x: 1, y: 0 })}
                  onPointerUp={() => onInput({ kind: 'move', x: 0, y: 0 })}
                  onPointerCancel={() => onInput({ kind: 'move', x: 0, y: 0 })}
                >
                  ▶
                </button>
              </div>
            </DraggableSlot>
          ) : (
            <div className="nx-card" style={{ padding: '16px 18px', borderColor: '#22d3ee', textAlign: 'center' }}>
              <Gauge size={28} color="#22d3ee" />
              <div style={{ fontSize: '0.8rem', fontWeight: 700, marginTop: 4 }}>
                {lang === 'es' ? 'Inclina para girar' : 'Tilt phone to steer'}
              </div>
            </div>
          )}

          <DraggableSlot slotId="pedals" prefs={prefs} editLayout={editLayout} onUpdateOffset={updateOffset}>
            <div style={{ display: 'flex', gap: 10, opacity: prefs.opacity }}>
              <button
                type="button"
                disabled={editLayout}
                className="nx-btn nx-btn-danger nx-touch-zone"
                style={{ width: 70 * prefs.scale, height: 98 * prefs.scale, fontWeight: 800 }}
                onPointerDown={() => onInput({ kind: 'button', action: 'brake', pressed: true })}
                onPointerUp={() => onInput({ kind: 'button', action: 'brake', pressed: false })}
                onPointerCancel={() => onInput({ kind: 'button', action: 'brake', pressed: false })}
              >
                FRENO
              </button>
              {mode === 'neon-drift' && (
                <button
                  type="button"
                  disabled={editLayout}
                  className="nx-btn nx-btn-cyan nx-touch-zone"
                  style={{ width: 72 * prefs.scale, height: 98 * prefs.scale, fontWeight: 800 }}
                  onPointerDown={() => onInput({ kind: 'button', action: 'drift', pressed: true })}
                  onPointerUp={() => onInput({ kind: 'button', action: 'drift', pressed: false })}
                  onPointerCancel={() => onInput({ kind: 'button', action: 'drift', pressed: false })}
                >
                  DRIFT
                </button>
              )}
              <button
                type="button"
                disabled={editLayout}
                className="nx-btn nx-btn-primary nx-touch-zone"
                style={{ width: 82 * prefs.scale, height: 114 * prefs.scale, fontWeight: 800 }}
                onPointerDown={() => onInput({ kind: 'button', action: 'throttle', pressed: true })}
                onPointerUp={() => onInput({ kind: 'button', action: 'throttle', pressed: false })}
                onPointerCancel={() => onInput({ kind: 'button', action: 'throttle', pressed: false })}
              >
                GAS
              </button>
            </div>
          </DraggableSlot>
        </div>
      </div>
    );
  }

  // 3. ACTION / PLATFORMER / FIGHTER / SPORTS PAD (Customizable 360 Joystick + Multitouch Action Buttons)
  if (layout === 'joystick_buttons' || layout === 'sports_pad') {
    const customBtns = (prompt?.customData?.buttons as string[] | undefined) ??
      (layout === 'sports_pad'
        ? [
            String(prompt?.customData?.primaryAction ?? 'kick'),
            String(prompt?.customData?.secondaryAction ?? 'dash'),
          ]
        : ['attack', 'dash']);

    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 14, flex: 1 }}>
        <DraggableSlot slotId="joystick" prefs={prefs} editLayout={editLayout} onUpdateOffset={updateOffset}>
          <VirtualJoystick
            size={joySize}
            accentColor={playerColor}
            mode={prefs.joystickMode}
            deadzone={prefs.deadzone}
            sensitivity={prefs.sensitivity}
            opacity={prefs.opacity}
            scheme={prefs.scheme}
            disabled={editLayout}
            onMove={(x, y) => onInput({ kind: 'move', x, y, source: 'touch' })}
          />
        </DraggableSlot>

        <div style={{ display: 'grid', gridTemplateColumns: customBtns.length > 2 ? '1fr 1fr' : '1fr', gap: 12 }}>
          {customBtns.map((act) => {
            const meta = getActionMeta(act);
            const active = Boolean(pressedBtns[act]);
            return (
              <DraggableSlot
                key={act}
                slotId={`btn_${act}`}
                prefs={prefs}
                editLayout={editLayout}
                onUpdateOffset={updateOffset}
              >
                <button
                  type="button"
                  disabled={editLayout}
                  className="nx-card nx-touch-zone"
                  style={{
                    minWidth: Math.round(92 * prefs.scale),
                    minHeight: Math.round(70 * prefs.scale),
                    borderRadius: prefs.scheme === 'arcade' ? '50%' : 20,
                    background: active ? meta.color : `${meta.color}28`,
                    border: `2px solid ${meta.color}`,
                    color: active ? '#030712' : '#ffffff',
                    opacity: prefs.opacity,
                    transform: active ? 'scale(0.92)' : 'scale(1)',
                    transition: 'transform 0.08s ease, background-color 0.08s ease',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    fontSize: '0.78rem',
                    fontWeight: 800,
                  }}
                  onPointerDown={(e) => {
                    if (editLayout) return;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    setPressedBtns((prev) => ({ ...prev, [act]: true }));
                    onInput({ kind: 'button', action: act, pressed: true });
                  }}
                  onPointerUp={() => {
                    setPressedBtns((prev) => ({ ...prev, [act]: false }));
                    onInput({ kind: 'button', action: act, pressed: false });
                  }}
                  onPointerCancel={() => {
                    setPressedBtns((prev) => ({ ...prev, [act]: false }));
                    onInput({ kind: 'button', action: act, pressed: false });
                  }}
                >
                  {meta.icon}
                  <span>{meta.label}</span>
                </button>
              </DraggableSlot>
            );
          })}
        </div>
      </div>
    );
  }

  // 4. TRIVIA OPTIONS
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
              opacity: prompt?.locked ? 0.45 : prefs.opacity,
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
            opacity: prefs.opacity,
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
            opacity: prefs.opacity,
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
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          {prompt?.promptText && <span style={{ fontWeight: 700, color: '#22d3ee', fontSize: '0.86rem' }}>{prompt.promptText[lang]}</span>}
          {game.sensors.microphone && (
            <button
              type="button"
              className={`nx-btn ${micActive ? 'nx-btn-cyan' : ''}`}
              style={{ padding: '6px 10px', fontSize: '0.75rem' }}
              onClick={() => void toggleMic()}
            >
              {micActive ? <Mic size={14} /> : <MicOff size={14} />}
              {micActive ? `${t(lang, 'micActive')} (${Math.round(micLevel * 100)}%)` : t(lang, 'micEnable')}
            </button>
          )}
        </div>
        {micMsg && <div style={{ fontSize: '0.76rem', color: '#fbbf24' }}>{micMsg}</div>}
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
                opacity: prompt?.locked ? 0.4 : prefs.opacity,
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
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className={`nx-btn ${micActive ? 'nx-btn-cyan' : ''}`}
            style={{ padding: '6px 10px', fontSize: '0.75rem' }}
            onClick={() => void toggleMic()}
          >
            {micActive ? <Mic size={14} /> : <MicOff size={14} />}
            {micActive ? `${t(lang, 'micActive')} (${Math.round(micLevel * 100)}%)` : t(lang, 'micEnable')}
          </button>
        </div>
        {micMsg && <div style={{ fontSize: '0.76rem', color: '#fbbf24' }}>{micMsg}</div>}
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
                  opacity: prefs.opacity,
                }}
              >
                {info.label}
              </button>
            );
          })}
        </div>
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
          style={{ height: Math.round(180 * prefs.scale), fontSize: '1.5rem', fontWeight: 800, borderRadius: 28, opacity: prefs.opacity }}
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
                opacity: prompt?.locked ? 0.45 : prefs.opacity,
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
