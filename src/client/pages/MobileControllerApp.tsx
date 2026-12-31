import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, HeartHandshake, Settings, Sliders, Smartphone, Wifi, WifiOff } from 'lucide-react';
import { getGameById } from '../../shared/game-catalog/index.js';
import { t } from '../../shared/localization.js';
import type { ControllerInputPayload, ServerToClientMessage } from '../../shared/protocol.js';
import {
  PLAYER_COLORS,
  type ControllerPromptState,
  type MatchResults,
  type RoomPublicState,
} from '../../shared/types.js';
import { audioManager } from '../audio-manager/AudioManager.js';
import { MercadoPagoModal } from '../components/MercadoPagoModal.js';
import { NexoraLogo } from '../components/NexoraLogo.js';
import { SettingsModal, type AppSettings } from '../components/SettingsModal.js';
import { ControlCustomizerModal } from '../controller-system/ControlCustomizerModal.js';
import {
  loadControlPreferences,
  resetControlPreferences,
  saveControlPreferences,
  type GameControlPreferences,
} from '../controller-system/ControlPreferences.js';
import { MobileControllerRenderer } from '../controller-system/MobileControllerRenderer.js';
import { useControllerTransport } from '../multiplayer-network/useControllerTransport.js';
import {
  detectSensorCapabilities,
  requestMotionAndOrientationPermission,
  triggerHaptic,
  WakeLockController,
} from '../sensor-manager/SensorManager.js';

export function MobileControllerApp({
  initialCode = '',
  settings,
  onSettingsChange,
  compactHeader = false,
}: {
  initialCode?: string;
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
  compactHeader?: boolean;
}) {
  const { lang } = settings;
  const [code, setCode] = useState(initialCode.toUpperCase());
  const [name, setName] = useState('');
  const [colorId, setColorId] = useState(PLAYER_COLORS[0].id);
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [playerId, setPlayerId] = useState<string>('');
  const [prompt, setPrompt] = useState<ControllerPromptState | null>(null);
  const [results, setResults] = useState<MatchResults | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isJoining, setIsJoining] = useState<boolean>(false);
  const didAutoReconnectRef = useRef<boolean>(false);

  const [sensorsEnabled, setSensorsEnabled] = useState(false);
  const [tiltSteer, setTiltSteer] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [donateOpen, setDonateOpen] = useState(false);
  const [customizerOpen, setCustomizerOpen] = useState(false);
  const [editLayoutMode, setEditLayoutMode] = useState(false);

  const activeGame = room ? getGameById(room.gameId) : undefined;
  const [ctrlPrefs, setCtrlPrefs] = useState<GameControlPreferences>(() =>
    loadControlPreferences(room?.gameId ?? 'default', settings.controlSize)
  );

  useEffect(() => {
    if (room?.gameId) {
      setCtrlPrefs(loadControlPreferences(room.gameId, settings.controlSize));
      setEditLayoutMode(false);
    }
  }, [room?.gameId, settings.controlSize]);

  const updateCtrlPrefs = (next: GameControlPreferences) => {
    setCtrlPrefs(next);
    if (room?.gameId) saveControlPreferences(room.gameId, next);
  };

  const wakeLockRef = useRef<WakeLockController | null>(null);
  const sensorCaps = useMemo(() => detectSensorCapabilities(), []);

  useEffect(() => {
    if (initialCode) setCode(initialCode.toUpperCase());
  }, [initialCode]);

  const handleServerMsg = useCallback((msg: ServerToClientMessage) => {
    switch (msg.type) {
      case 'player_joined':
        setIsJoining(false);
        setRoom(msg.room);
        setPlayerId(msg.playerId);
        setErrorMsg(null);
        sessionStorage.setItem('nexora_session', JSON.stringify({ code: msg.room.code, token: msg.sessionToken }));
        triggerHaptic('score');
        break;
      case 'room_state':
        setRoom(msg.room);
        if (msg.room.phase === 'lobby') {
          setPrompt(null);
          setResults(null);
        }
        break;
      case 'game_started':
        setResults(null);
        void wakeLockRef.current?.acquire();
        break;
      case 'controller_prompt':
        setPrompt(msg.prompt);
        break;
      case 'haptic':
        triggerHaptic(msg.event.pattern);
        break;
      case 'game_finished':
        setResults(msg.results);
        setRoom(msg.room);
        void wakeLockRef.current?.release();
        break;
      case 'kicked':
      case 'room_closed':
        setIsJoining(false);
        sessionStorage.removeItem('nexora_session');
        setRoom(null);
        setPlayerId('');
        setPrompt(null);
        setErrorMsg(msg.reason);
        void wakeLockRef.current?.release();
        break;
      case 'error':
        setIsJoining(false);
        setErrorMsg(msg.message);
        break;
    }
  }, []);

  const { status, transportMode, latencyMs, send } = useControllerTransport(handleServerMsg);

  useEffect(() => {
    wakeLockRef.current = new WakeLockController();
    return () => {
      void wakeLockRef.current?.release();
    };
  }, []);

  // Reconnect ONLY once on initial mount if user refreshes while already inside the same room
  useEffect(() => {
    if (didAutoReconnectRef.current || room) return;
    didAutoReconnectRef.current = true;
    try {
      const saved = JSON.parse(sessionStorage.getItem('nexora_session') || 'null');
      if (saved?.code && saved?.token && initialCode && saved.code === initialCode.toUpperCase()) {
        setIsJoining(true);
        send({ type: 'player_reconnect', code: saved.code, sessionToken: saved.token });
      }
    } catch {
      // ignore
    }
  }, [initialCode, room, send]);

  useEffect(() => {
    if (!sensorsEnabled) return;
    const onOrient = (e: DeviceOrientationEvent) => {
      const gamma = typeof e.gamma === 'number' ? e.gamma : 0;
      const normalized = Math.max(-1, Math.min(1, gamma / 35));
      setTiltSteer(+normalized.toFixed(2));
    };
    window.addEventListener('deviceorientation', onOrient);
    return () => window.removeEventListener('deviceorientation', onOrient);
  }, [sensorsEnabled]);

  const me = room?.players.find((p) => p.id === playerId);

  const handleEnableSensors = async () => {
    if (sensorsEnabled) {
      setSensorsEnabled(false);
      return;
    }
    const ok = await requestMotionAndOrientationPermission();
    setSensorsEnabled(ok && sensorCaps.hasOrientation);
    if (!ok) {
      setErrorMsg(t(lang, 'sensorsFallback'));
    }
  };

  const sendInput = useCallback(
    (input: ControllerInputPayload) => {
      send({ type: 'player_input', input });
    },
    [send]
  );

  return (
    <div className="nx-mobile-shell" onPointerDown={() => audioManager.unlock()}>
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, gap: 8 }}>
        <NexoraLogo compact />
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <span className="nx-pill" style={{ fontSize: '0.72rem' }}>
            {status === 'connected' ? <Wifi size={12} /> : <WifiOff size={12} />}
            {transportMode !== 'none' ? `${transportMode.toUpperCase()} · ` : ''}
            {latencyMs}ms
          </span>
          {room?.phase === 'playing' && (
            <button
              type="button"
              className={`nx-btn ${editLayoutMode ? 'nx-btn-cyan' : ''}`}
              style={{ padding: 7 }}
              onClick={() => setCustomizerOpen(true)}
              aria-label={t(lang, 'customizeControls')}
            >
              <Sliders size={15} />
            </button>
          )}
          {!compactHeader && (
            <button type="button" className="nx-btn nx-btn-mp" style={{ padding: '6px 10px', fontSize: '0.78rem' }} onClick={() => setDonateOpen(true)}>
              <HeartHandshake size={14} />
            </button>
          )}
          <button type="button" className="nx-btn" style={{ padding: 7 }} onClick={() => setSettingsOpen(true)} aria-label="Settings">
            <Settings size={15} />
          </button>
        </div>
      </header>

      {errorMsg && (
        <div
          role="alert"
          className="nx-card"
          style={{ padding: '10px 14px', marginBottom: 10, borderColor: '#f43f5e', background: 'rgba(244,63,94,0.18)', fontSize: '0.86rem' }}
        >
          {errorMsg}
        </div>
      )}

      {!room && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!code.trim() || !name.trim()) return;
            setErrorMsg(null);
            setIsJoining(true);
            send({
              type: 'player_join',
              code: code.trim().toUpperCase(),
              name: name.trim(),
              colorId,
              deviceLabel: navigator.userAgent.includes('Mobile') ? 'Smartphone' : 'Browser',
              hasSensors: sensorCaps.hasOrientation || sensorCaps.hasMotion,
            });
          }}
          className="nx-card"
          style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 14, marginTop: 8 }}
        >
          <div>
            <h1 style={{ fontSize: '1.35rem' }}>{t(lang, 'joinTitle')}</h1>
            <p style={{ color: 'var(--nx-text-muted)', fontSize: '0.86rem', margin: '4px 0 0' }}>
              {t(lang, 'joinSubtitle')}
            </p>
          </div>

          <input
            type="text"
            maxLength={6}
            required
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder={t(lang, 'roomCodePlaceholder')}
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: '#080d1e',
              border: '2px solid rgba(34,211,238,0.45)',
              color: '#22d3ee',
              fontSize: '1.3rem',
              fontWeight: 800,
              letterSpacing: '0.16em',
              textAlign: 'center',
            }}
          />

          <input
            type="text"
            maxLength={16}
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t(lang, 'playerNamePlaceholder')}
            style={{
              padding: '12px 14px',
              borderRadius: 12,
              background: '#080d1e',
              border: '1px solid rgba(255,255,255,0.2)',
              color: '#ffffff',
              fontSize: '1rem',
            }}
          />

          <div>
            <div style={{ fontSize: '0.82rem', color: 'var(--nx-text-muted)', marginBottom: 8 }}>
              {t(lang, 'chooseColor')}
            </div>
            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
              {PLAYER_COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-label={c.name[lang]}
                  onClick={() => setColorId(c.id)}
                  style={{
                    width: 38,
                    height: 38,
                    borderRadius: '50%',
                    background: c.hex,
                    border: colorId === c.id ? '3px solid #ffffff' : '2px solid transparent',
                    boxShadow: colorId === c.id ? `0 0 14px ${c.hex}` : 'none',
                  }}
                />
              ))}
            </div>
          </div>

          <button type="submit" disabled={isJoining} className="nx-btn nx-btn-primary" style={{ padding: 14, fontSize: '1.05rem' }}>
            {isJoining
              ? lang === 'es'
                ? 'Conectando a la sala...'
                : 'Connecting to room...'
              : t(lang, 'joinButton')}
          </button>
        </form>
      )}

      {room && me && room.phase === 'lobby' && (
        <div className="nx-card" style={{ padding: 20, display: 'flex', flexDirection: 'column', gap: 16, flex: 1 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <span className="nx-pill" style={{ borderColor: me.colorHex, color: me.colorHex }}>
                {me.name}
              </span>
              <h2 style={{ fontSize: '1.35rem', marginTop: 8 }}>{activeGame?.title ?? room.gameId}</h2>
            </div>
            <span className="nx-pill">{room.code}</span>
          </div>

          <p style={{ color: 'var(--nx-text-muted)', margin: 0 }}>{t(lang, 'waitingHost')}</p>

          <button
            type="button"
            className={`nx-btn ${me.ready ? 'nx-btn-cyan' : 'nx-btn-primary'}`}
            style={{ padding: 14, fontSize: '1rem' }}
            onClick={() => send({ type: 'player_ready', ready: !me.ready })}
          >
            <CheckCircle2 size={18} />
            {me.ready ? t(lang, 'readyConfirmed') : t(lang, 'readyToggle')}
          </button>

          {sensorCaps.hasOrientation && (
            <button type="button" className="nx-btn" onClick={() => void handleEnableSensors()}>
              <Smartphone size={16} />
              {sensorsEnabled ? t(lang, 'sensorsActive') : t(lang, 'enableSensors')}
            </button>
          )}
        </div>
      )}

      {room && me && room.phase === 'playing' && activeGame && (
        <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
          <div
            className="nx-card"
            style={{
              padding: '8px 12px',
              borderColor: me.colorHex,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ width: 10, height: 10, borderRadius: '50%', background: me.colorHex }} />
              <strong>{me.name}</strong>
            </div>
            <span style={{ fontSize: '0.8rem', color: 'var(--nx-text-muted)' }}>
              {activeGame.title} · {activeGame.renderDimension}
            </span>
            <strong style={{ color: '#22d3ee' }}>{me.score} pts</strong>
          </div>

          {editLayoutMode && (
            <div
              className="nx-card"
              style={{
                padding: '7px 12px',
                borderColor: '#22d3ee',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.78rem',
              }}
            >
              <span>{lang === 'es' ? 'Arrastra botones o joystick para moverlos' : 'Drag buttons or joystick to reposition'}</span>
              <button type="button" className="nx-btn nx-btn-cyan" style={{ padding: '4px 10px', fontSize: '0.75rem' }} onClick={() => setEditLayoutMode(false)}>
                OK
              </button>
            </div>
          )}

          <MobileControllerRenderer
            game={activeGame}
            prompt={prompt}
            lang={lang}
            playerColor={me.colorHex}
            prefs={ctrlPrefs}
            editLayout={editLayoutMode}
            tiltSteerValue={tiltSteer}
            tiltEnabled={sensorsEnabled}
            onToggleTilt={() => void handleEnableSensors()}
            onUpdatePrefs={updateCtrlPrefs}
            onInput={sendInput}
          />

          {room.paused && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                borderRadius: 16,
                background: 'rgba(5,8,20,0.84)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.3rem',
                color: '#22d3ee',
                zIndex: 20,
              }}
            >
              {t(lang, 'pausedBanner')}
            </div>
          )}
        </div>
      )}

      {room && me && room.phase === 'results' && results && (
        <div className="nx-card" style={{ padding: 24, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 14, flex: 1, justifyContent: 'center' }}>
          <h2>{results.summaryText[lang]}</h2>
          <div style={{ fontSize: '2.2rem', fontWeight: 800, color: me.colorHex }}>{me.score} pts</div>
          <p style={{ color: 'var(--nx-text-muted)' }}>
            {lang === 'es' ? 'Esperando revancha o cambio de juego del anfitrión...' : 'Waiting for host rematch or next game...'}
          </p>
        </div>
      )}

      <ControlCustomizerModal
        open={customizerOpen}
        onClose={() => setCustomizerOpen(false)}
        lang={lang}
        prefs={ctrlPrefs}
        editLayoutMode={editLayoutMode}
        onToggleEditLayout={() => setEditLayoutMode((v) => !v)}
        onChange={updateCtrlPrefs}
        onReset={() => {
          if (room?.gameId) setCtrlPrefs(resetControlPreferences(room.gameId, settings.controlSize));
        }}
      />

      <MercadoPagoModal open={donateOpen} onClose={() => setDonateOpen(false)} lang={lang} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onChange={onSettingsChange} />
    </div>
  );
}
