import { useEffect, useRef, useState } from 'react';
import { Compass, Crosshair, Hand, Smartphone, Zap } from 'lucide-react';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import { t } from '../../shared/localization.js';
import type { Language } from '../../shared/types.js';
import {
  detectSensorCapabilities,
  requestMotionAndOrientationPermission,
} from '../sensor-manager/SensorManager.js';
import type { GameControlPreferences } from './ControlPreferences.js';

export function TableTennisMotionController({
  lang,
  playerColor,
  prefs,
  onUpdatePrefs,
  onInput,
}: {
  lang: Language;
  playerColor: string;
  prefs: GameControlPreferences;
  onUpdatePrefs: (next: GameControlPreferences) => void;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const caps = detectSensorCapabilities();
  const [sensorMode, setSensorMode] = useState<boolean>(
    prefs.preferSensors && (caps.hasOrientation || caps.hasMotion)
  );
  const [sensorActive, setSensorActive] = useState<boolean>(false);
  const [sensorError, setSensorError] = useState<string | null>(null);

  const zeroRef = useRef<{ beta: number; gamma: number }>({ beta: 25, gamma: 0 });
  const latestOrientRef = useRef<{ beta: number; gamma: number; pitch: number; roll: number; x: number; y: number }>({
    beta: 25,
    gamma: 0,
    pitch: 0,
    roll: 0,
    x: 0,
    y: 0,
  });
  const lastSwingAtRef = useRef<number>(0);

  const [visualPose, setVisualPose] = useState({ x: 0, y: 0, pitch: 0, roll: 0, swingFlash: false });
  const touchStartRef = useRef<{ x: number; y: number; t: number } | null>(null);

  const calibrateCenter = () => {
    zeroRef.current = {
      beta: latestOrientRef.current.beta,
      gamma: latestOrientRef.current.gamma,
    };
  };

  const activatePhysicalSensors = async () => {
    const ok = await requestMotionAndOrientationPermission();
    if (!ok || (!caps.hasOrientation && !caps.hasMotion)) {
      setSensorError(
        lang === 'es'
          ? 'Tu navegador/dispositivo no expone giroscopio o acelerómetro. Modo táctil activo.'
          : 'Device gyroscope/accelerometer unavailable. Touch mode active.'
      );
      setSensorMode(false);
      setSensorActive(false);
      return;
    }
    setSensorError(null);
    setSensorMode(true);
    setSensorActive(true);
    onUpdatePrefs({ ...prefs, preferSensors: true });
  };

  useEffect(() => {
    if (!sensorMode) {
      setSensorActive(false);
      return;
    }

    let gotEvent = false;
    let lastEmitAt = 0;

    const onOrientation = (e: DeviceOrientationEvent) => {
      if (typeof e.beta !== 'number' || typeof e.gamma !== 'number') return;
      gotEvent = true;
      setSensorActive(true);

      const dBeta = e.beta - zeroRef.current.beta;
      const dGamma = e.gamma - zeroRef.current.gamma;
      const sens = prefs.imuSensitivity;

      const x = Math.max(-1, Math.min(1, (dGamma / 38) * sens));
      const y = Math.max(-1, Math.min(1, (dBeta / 38) * sens));
      const pitch = Math.max(-1.2, Math.min(1.2, (dBeta / 45) * sens));
      const roll = Math.max(-1.2, Math.min(1.2, (dGamma / 45) * sens));

      latestOrientRef.current = { beta: e.beta, gamma: e.gamma, pitch, roll, x, y };
      setVisualPose((prev) => ({ ...prev, x, y, pitch, roll }));

      const now = performance.now();
      if (now - lastEmitAt > 36) {
        lastEmitAt = now;
        onInput({
          kind: 'racket_imu',
          x: +x.toFixed(2),
          y: +y.toFixed(2),
          pitch: +pitch.toFixed(2),
          roll: +roll.toFixed(2),
          swingPower: 0,
          swingDirX: 0,
          swingDirY: 0,
          isSwing: false,
          source: 'imu',
        });
      }
    };

    const onMotion = (e: DeviceMotionEvent) => {
      const acc = e.acceleration ?? e.accelerationIncludingGravity;
      const rot = e.rotationRate;
      const ax = acc?.x ?? 0;
      const ay = acc?.y ?? 0;
      const az = acc?.z ?? 0;
      const mag = Math.hypot(ax, ay, az);
      const rotMag = Math.hypot(rot?.alpha ?? 0, rot?.beta ?? 0, rot?.gamma ?? 0);

      // Recognize swing impulse via accelerometer + gyroscope rotationRate
      const threshold = prefs.swingThreshold;
      const now = Date.now();
      if ((mag > threshold || rotMag > 160) && now - lastSwingAtRef.current > 240) {
        lastSwingAtRef.current = now;
        const power = Math.min(2.2, Math.max(0.5, (mag / threshold) * 1.05));
        const pose = latestOrientRef.current;

        onInput({
          kind: 'racket_imu',
          x: +pose.x.toFixed(2),
          y: +pose.y.toFixed(2),
          pitch: +pose.pitch.toFixed(2),
          roll: +pose.roll.toFixed(2),
          swingPower: +power.toFixed(2),
          swingDirX: +Math.max(-1, Math.min(1, ax / 12 + pose.roll * 0.5)).toFixed(2),
          swingDirY: +Math.max(-1, Math.min(1, ay / 12 + pose.pitch * 0.4)).toFixed(2),
          isSwing: true,
          source: 'imu',
        });
        setVisualPose((prev) => ({ ...prev, swingFlash: true }));
        window.setTimeout(() => setVisualPose((prev) => ({ ...prev, swingFlash: false })), 180);
      }
    };

    window.addEventListener('deviceorientation', onOrientation);
    window.addEventListener('devicemotion', onMotion);

    const probeTimeout = window.setTimeout(() => {
      if (!gotEvent && caps.requiresPermission) {
        setSensorActive(false);
      }
    }, 1000);

    return () => {
      clearTimeout(probeTimeout);
      window.removeEventListener('deviceorientation', onOrientation);
      window.removeEventListener('devicemotion', onMotion);
    };
  }, [sensorMode, prefs.imuSensitivity, prefs.swingThreshold, caps.requiresPermission, onInput]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
      {/* Top mode switcher & calibration bar */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        {sensorMode ? (
          <>
            <button type="button" className="nx-btn nx-btn-cyan" style={{ flex: 1, padding: '8px 10px', fontSize: '0.82rem' }} onClick={calibrateCenter}>
              <Crosshair size={15} />
              {t(lang, 'calibrateSensors')}
            </button>
            <button
              type="button"
              className="nx-btn"
              style={{ padding: '8px 10px', fontSize: '0.8rem' }}
              onClick={() => {
                setSensorMode(false);
                onUpdatePrefs({ ...prefs, preferSensors: false });
              }}
            >
              <Hand size={15} />
              {t(lang, 'switchToTouch')}
            </button>
          </>
        ) : (
          <button
            type="button"
            className="nx-btn nx-btn-primary"
            style={{ width: '100%', padding: '9px 12px', fontSize: '0.84rem' }}
            onClick={() => void activatePhysicalSensors()}
          >
            <Smartphone size={16} />
            {t(lang, 'switchToMotion')}
          </button>
        )}
      </div>

      {sensorError && (
        <div className="nx-card" style={{ padding: '8px 10px', fontSize: '0.78rem', borderColor: '#f59e0b', color: '#fde68a' }}>
          {sensorError}
        </div>
      )}

      {/* When real motion sensors are active, touch controls disappear and show clean live 3D racket feedback */}
      {sensorMode ? (
        <div
          className="nx-card"
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 12,
            padding: 16,
            borderColor: visualPose.swingFlash ? '#22d3ee' : playerColor,
            background: visualPose.swingFlash ? 'rgba(34,211,238,0.18)' : undefined,
          }}
        >
          <span className="nx-pill" style={{ color: '#34d399', borderColor: '#10b981' }}>
            <Compass size={13} />
            {sensorActive ? t(lang, 'motionModeActive') : lang === 'es' ? 'Toca Calibrar o activa permiso IMU' : 'Tap Calibrate or grant IMU permission'}
          </span>

          {!sensorActive && caps.requiresPermission && (
            <button type="button" className="nx-btn nx-btn-primary" onClick={() => void activatePhysicalSensors()}>
              <Zap size={16} />
              {t(lang, 'enableSensors')}
            </button>
          )}

          {/* Live 3D-perspective racket visual */}
          <div
            style={{
              width: 120,
              height: 150,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              transform: `translate(${visualPose.x * 36}px, ${visualPose.y * 22}px) perspective(300px) rotateX(${visualPose.pitch * 38}deg) rotateZ(${visualPose.roll * 42}deg)`,
              transition: 'transform 0.05s linear',
            }}
          >
            <div
              style={{
                width: 96,
                height: 102,
                borderRadius: '50%',
                background: `radial-gradient(circle at 35% 30%, ${playerColor}, #0f172a)`,
                border: '3px solid #f8fafc',
                boxShadow: `0 10px 28px ${playerColor}66`,
              }}
            />
            <div style={{ width: 20, height: 42, background: '#b45309', borderRadius: '0 0 8px 8px' }} />
          </div>

          {/* Live IMU sensitivity & swing threshold tuning */}
          <div style={{ width: '100%', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <label style={{ fontSize: '0.74rem', color: 'var(--nx-text-muted)' }}>
              {t(lang, 'sensitivityLabel')}: {prefs.imuSensitivity.toFixed(1)}x
              <input
                type="range"
                min={0.6}
                max={2.4}
                step={0.1}
                value={prefs.imuSensitivity}
                onChange={(e) => onUpdatePrefs({ ...prefs, imuSensitivity: Number(e.target.value) })}
                style={{ width: '100%', accentColor: '#22d3ee' }}
              />
            </label>
            <label style={{ fontSize: '0.74rem', color: 'var(--nx-text-muted)' }}>
              Swing: {prefs.swingThreshold.toFixed(1)}
              <input
                type="range"
                min={3.5}
                max={16}
                step={0.5}
                value={prefs.swingThreshold}
                onChange={(e) => onUpdatePrefs({ ...prefs, swingThreshold: Number(e.target.value) })}
                style={{ width: '100%', accentColor: '#a855f7' }}
              />
            </label>
          </div>
        </div>
      ) : (
        /* Touch Swipe Racket Fallback (when device lacks IMU or user prefers touch) */
        <div
          className="nx-card nx-touch-zone"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = ((e.clientX - rect.left) / rect.width) * 2 - 1;
            const ny = ((e.clientY - rect.top) / rect.height) * 2 - 1;
            touchStartRef.current = { x: e.clientX, y: e.clientY, t: performance.now() };
            setVisualPose((prev) => ({ ...prev, x: nx, y: ny }));
            onInput({
              kind: 'racket_imu',
              x: +nx.toFixed(2),
              y: +(-ny).toFixed(2),
              pitch: +(-ny * 0.6).toFixed(2),
              roll: +(nx * 0.7).toFixed(2),
              swingPower: 0,
              swingDirX: 0,
              swingDirY: 0,
              isSwing: false,
              source: 'touch',
            });
          }}
          onPointerMove={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
            const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
            setVisualPose((prev) => ({ ...prev, x: nx, y: ny }));
            onInput({
              kind: 'racket_imu',
              x: +nx.toFixed(2),
              y: +(-ny).toFixed(2),
              pitch: +(-ny * 0.6).toFixed(2),
              roll: +(nx * 0.7).toFixed(2),
              swingPower: 0,
              swingDirX: 0,
              swingDirY: 0,
              isSwing: false,
              source: 'touch',
            });
          }}
          onPointerUp={(e) => {
            const start = touchStartRef.current;
            touchStartRef.current = null;
            if (!start) return;
            const dt = Math.max(20, performance.now() - start.t);
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            const speed = Math.hypot(dx, dy) / dt;
            if (speed > 0.25 || dt < 220) {
              const rect = e.currentTarget.getBoundingClientRect();
              const nx = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));
              const ny = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / rect.height) * 2 - 1));
              onInput({
                kind: 'racket_imu',
                x: +nx.toFixed(2),
                y: +(-ny).toFixed(2),
                pitch: +(-ny * 0.7).toFixed(2),
                roll: +(nx * 0.8).toFixed(2),
                swingPower: +Math.min(2.0, Math.max(0.7, speed * 0.9)).toFixed(2),
                swingDirX: +Math.max(-1, Math.min(1, dx / 120)).toFixed(2),
                swingDirY: +Math.max(-1, Math.min(1, -dy / 120)).toFixed(2),
                isSwing: true,
                source: 'touch',
              });
            }
          }}
          style={{
            flex: 1,
            minHeight: 220,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            border: `2px dashed ${playerColor}`,
            background: 'radial-gradient(circle, rgba(16,185,129,0.16), rgba(7,9,19,0.9))',
          }}
        >
          <Hand size={34} color={playerColor} />
          <strong style={{ fontSize: '0.96rem' }}>
            {lang === 'es' ? 'Desliza para mover y golpear la pelota' : 'Swipe to position and swing paddle'}
          </strong>
          <span style={{ fontSize: '0.78rem', color: 'var(--nx-text-muted)' }}>
            {lang === 'es' ? 'Alternativa táctil de alta precisión' : 'High-precision touch fallback'}
          </span>
        </div>
      )}
    </div>
  );
}
