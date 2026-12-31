import { useRef, useState } from 'react';

export function VirtualJoystick({
  size = 152,
  accentColor = '#22d3ee',
  onMove,
}: {
  size?: number;
  accentColor?: string;
  onMove: (x: number, y: number) => void;
}) {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [knob, setKnob] = useState({ x: 0, y: 0 });

  const radius = size / 2 - 22;

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > radius) {
      dx = (dx / dist) * radius;
      dy = (dy / dist) * radius;
    }
    setKnob({ x: dx, y: dy });
    onMove(+(dx / radius).toFixed(2), +(dy / radius).toFixed(2));
  };

  return (
    <div
      ref={padRef}
      className="nx-touch-zone"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        pointerIdRef.current = e.pointerId;
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerMove={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        updateFromPointer(e.clientX, e.clientY);
      }}
      onPointerUp={(e) => {
        if (pointerIdRef.current !== e.pointerId) return;
        pointerIdRef.current = null;
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      onPointerCancel={() => {
        pointerIdRef.current = null;
        setKnob({ x: 0, y: 0 });
        onMove(0, 0);
      }}
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        background: 'radial-gradient(circle, rgba(30,41,59,0.9), rgba(15,23,42,0.95))',
        border: `2px solid ${accentColor}66`,
        position: 'relative',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `inset 0 0 24px ${accentColor}22`,
      }}
    >
      <div
        style={{
          width: 54,
          height: 54,
          borderRadius: '50%',
          background: `linear-gradient(135deg, ${accentColor}, #6366f1)`,
          transform: `translate(${knob.x}px, ${knob.y}px)`,
          boxShadow: `0 6px 18px ${accentColor}66`,
          pointerEvents: 'none',
        }}
      />
    </div>
  );
}
