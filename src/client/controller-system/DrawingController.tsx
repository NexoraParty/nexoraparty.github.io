import { useEffect, useRef, useState } from 'react';
import { Eraser, Undo2 } from 'lucide-react';
import type { ControllerInputPayload } from '../../shared/protocol.js';

const BRUSH_COLORS = ['#22d3ee', '#f43f5e', '#f59e0b', '#10b981', '#a855f7', '#ffffff'];

export function DrawingController({
  secretWord,
  checkpoints,
  locked,
  onInput,
}: {
  secretWord?: string;
  checkpoints?: Array<{ x: number; y: number }>;
  locked?: boolean;
  onInput: (input: ControllerInputPayload) => void;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const pointsRef = useRef<Array<{ x: number; y: number }>>([]);
  const [color, setColor] = useState(BRUSH_COLORS[0]);
  const [size, setSize] = useState(6);

  const drawGuide = (ctx: CanvasRenderingContext2D, w: number, h: number) => {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#090e20';
    ctx.fillRect(0, 0, w, h);
    if (checkpoints && checkpoints.length > 1) {
      ctx.strokeStyle = 'rgba(34,211,238,0.28)';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      checkpoints.forEach((p, idx) => {
        if (idx === 0) ctx.moveTo(p.x * w, p.y * h);
        else ctx.lineTo(p.x * w, p.y * h);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      checkpoints.forEach((p) => {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(p.x * w, p.y * h, 6, 0, Math.PI * 2);
        ctx.fill();
      });
    }
  };

  useEffect(() => {
    const c = canvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d');
    if (ctx) drawGuide(ctx, c.width, c.height);
  }, [checkpoints, secretWord]);

  const getNormPos = (clientX: number, clientY: number) => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (clientX - r.left) / r.width)),
      y: Math.max(0, Math.min(1, (clientY - r.top) / r.height)),
    };
  };

  const flushStroke = () => {
    if (pointsRef.current.length > 0) {
      onInput({
        kind: 'draw_stroke',
        points: pointsRef.current,
        color,
        size,
      });
      pointsRef.current = [];
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
      {secretWord && (
        <div className="nx-card" style={{ padding: '10px 14px', textAlign: 'center', borderColor: '#22d3ee' }}>
          <span style={{ fontSize: '0.78rem', color: 'var(--nx-text-muted)' }}>Dibuja / Draw: </span>
          <strong style={{ fontSize: '1.15rem', color: '#22d3ee', letterSpacing: '0.06em' }}>{secretWord}</strong>
        </div>
      )}

      <canvas
        ref={canvasRef}
        width={420}
        height={320}
        className="nx-touch-zone"
        style={{
          width: '100%',
          flex: 1,
          minHeight: 210,
          borderRadius: 16,
          border: '1px solid rgba(99,102,241,0.4)',
          background: '#090e20',
          opacity: locked ? 0.55 : 1,
        }}
        onPointerDown={(e) => {
          if (locked) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drawingRef.current = true;
          const pt = getNormPos(e.clientX, e.clientY);
          pointsRef.current = [pt];
        }}
        onPointerMove={(e) => {
          if (!drawingRef.current || locked) return;
          const c = canvasRef.current;
          const ctx = c?.getContext('2d');
          const pt = getNormPos(e.clientX, e.clientY);
          const prev = pointsRef.current[pointsRef.current.length - 1];
          pointsRef.current.push(pt);
          if (c && ctx && prev) {
            ctx.strokeStyle = color;
            ctx.lineWidth = size;
            ctx.lineCap = 'round';
            ctx.beginPath();
            ctx.moveTo(prev.x * c.width, prev.y * c.height);
            ctx.lineTo(pt.x * c.width, pt.y * c.height);
            ctx.stroke();
          }
          if (pointsRef.current.length >= 16) {
            const last = pointsRef.current[pointsRef.current.length - 1];
            onInput({ kind: 'draw_stroke', points: pointsRef.current, color, size });
            pointsRef.current = [last];
          }
        }}
        onPointerUp={() => {
          if (!drawingRef.current) return;
          drawingRef.current = false;
          flushStroke();
        }}
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <div style={{ display: 'flex', gap: 6 }}>
          {BRUSH_COLORS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Color ${c}`}
              onClick={() => setColor(c)}
              style={{
                width: 30,
                height: 30,
                borderRadius: '50%',
                background: c,
                border: color === c ? '3px solid #ffffff' : '2px solid rgba(255,255,255,0.2)',
              }}
            />
          ))}
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {[4, 8, 14].map((s) => (
            <button
              key={s}
              type="button"
              className={`nx-btn ${size === s ? 'nx-btn-primary' : ''}`}
              style={{ padding: '6px 10px', fontSize: '0.78rem' }}
              onClick={() => setSize(s)}
            >
              {s}px
            </button>
          ))}
          <button
            type="button"
            className="nx-btn"
            style={{ padding: '6px 10px' }}
            onClick={() => onInput({ kind: 'draw_stroke', points: [], color, size, isUndo: true })}
            aria-label="Undo"
          >
            <Undo2 size={16} />
          </button>
          <button
            type="button"
            className="nx-btn nx-btn-danger"
            style={{ padding: '6px 10px' }}
            onClick={() => {
              const c = canvasRef.current;
              const ctx = c?.getContext('2d');
              if (c && ctx) drawGuide(ctx, c.width, c.height);
              onInput({ kind: 'draw_stroke', points: [], color, size, isClear: true });
            }}
            aria-label="Clear"
          >
            <Eraser size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
