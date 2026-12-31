import { useRef, useState } from 'react';

export function VirtualJoystick({
  size = 152,
  accentColor = '#22d3ee',
  mode = 'fixed',
  deadzone = 0.12,
  sensitivity = 1.0,
  opacity = 0.92,
  scheme = 'modern',
  disabled = false,
  onMove,
}: {
  size?: number;
  accentColor?: string;
  mode?: 'fixed' | 'floating';
  deadzone?: number;
  sensitivity?: number;
  opacity?: number;
  scheme?: 'modern' | 'arcade' | 'minimal';
  disabled?: boolean;
  onMove: (x: number, y: number) => void;
}) {
  const zoneRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const anchorRef = useRef<{ cx: number; cy: number } | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });
  const [floatingOffset, setFloatingOffset] = useState<{ x: number; y: number } | null>(null);

  const radius = size / 2 - 22;

  const computeVector = (clientX: number, clientY: number) => {
    const anchor = anchorRef.current;
    if (!anchor) return;
    let dx = clientX - anchor.cx;
    let dy = clientY - anchor.cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    setKnob({ x: dx, y: dy });

    const normDist = dist / radius;
    if (normDist < deadzone) {
      onMove(0, 0);
      return;
    }
    const remapped = Math.min(1, ((normDist - deadzone) / Math.max(0.05, 1 - deadzone)) * sensitivity);
    const angle = Math.atan2(dy, dx);
    onMove(+(Math.cos(angle) * remapped).toFixed(2), +(Math.sin(angle) * remapped).toFixed(2));
  };

  return (
    <div
      ref={zoneRef}
      className="nx-touch-zone"
      onPointerDown={(e) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerIdRef.current = e.pointerId;
        const rect = e.currentTarget.getBoundingClientRect();
        if (mode === 'floating') {
          anchorRef.current = { cx: e.clientX, cy: e.clientY };
          setFloatingOffset({ x: e.clientX - (rect.left + rect.width / 2), y: e.clientY - (rect.top + rect.height / 2) });
        } else {
          anchorRef.current = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2 };
          setFloatingOffset(null);
        }
        computeVector(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId || disabled) return;
        computeVector(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        pointerIdRef.current = null;
        anchorRef.current = null;
        setFloatingOffset(null);
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      onPointerCancel={() => {
        pointerIdRef.current = null;
        anchorRef.current = null;
        setFloatingOffset(null);
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      style={{
        width: size,
        height: size,
        opacity,
        borderRadius: '50%',
        background:
          scheme === 'minimal'
            ? 'rgba(15,23,42,0.45)'
            : scheme === 'arcade'
            ? 'radial-gradient(circle, rgba(30,27,75,0.95), rgba(7,9,19,0.98))'
            : 'radial-gradient(circle, rgba(30,41,59,0.85), rgba(15,23,42,0.92))',
        border: `2px ${mode === 'floating' ? 'dashed' : 'solid'} ${accentColor}77`,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: scheme === 'minimal' ? 'none' : `inset 0 0 24px ${accentColor}26`,
      }}
    >
      <div
        style={{
          width: Math.max(40, size * 0.36),
          height: Math.max(40, size * 0.36),
          borderRadius: '50%',
          background: `linear-gradient(135deg, ${accentColor}, #6366f1)`,
          transform: `translate(${(floatingOffset?.x ?? 0) + knob.x}px, ${(floatingOffset?.y ?? 0) + knob.y}px)`,
          boxShadow: `0 6px 18px ${accentColor}77`,
          pointerEvents: 'none',
          border: '2px solid rgba(255,255,255,0.38)',
        }}
      />
    </div>
  );
}
