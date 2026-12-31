import { useEffect, useRef } from 'react';
import type { CharacterAnimState, GameSnapshot } from '../../shared/types.js';
import { drawSpriteFromSheet } from './SpriteSheetEngine.js';
import { VfxSystem } from './VfxEngine.js';

export function RacingSportsCanvas({ snapshot }: { snapshot: GameSnapshot }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotRef = useRef<GameSnapshot>(snapshot);
  snapshotRef.current = snapshot;

  const vfxRef = useRef<VfxSystem>(new VfxSystem());
  const prevScoresRef = useRef<{ a: number; b: number; ballX: number; ballY: number }>({
    a: 0,
    b: 0,
    ballX: 500,
    ballY: 300,
  });
  const ballTrailRef = useRef<Array<{ x: number; y: number }>>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const vfx = vfxRef.current;
    let lastTime = performance.now();
    let rafId = 0;

    const renderLoop = () => {
      rafId = requestAnimationFrame(renderLoop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const timeSec = now / 1000;

      vfx.update(dt);

      const snap = snapshotRef.current;
      const s = snap.state;
      const w = canvas.width;
      const h = canvas.height;

      ctx.save();
      ctx.clearRect(0, 0, w, h);
      ctx.fillStyle = '#070b1a';
      ctx.fillRect(0, 0, w, h);
      vfx.applyShake(ctx);

      if (snap.gameId === 'obstacle-rush') {
        const laneYs = [170, 300, 430];
        const offset = (timeSec * 360) % 90;
        ctx.strokeStyle = 'rgba(34,211,238,0.16)';
        ctx.lineWidth = 2;
        for (let gx = -offset; gx < w; gx += 90) {
          ctx.beginPath();
          ctx.moveTo(gx, 90);
          ctx.lineTo(gx, 520);
          ctx.stroke();
        }
        for (const ly of laneYs) {
          ctx.fillStyle = 'rgba(15,23,42,0.8)';
          ctx.fillRect(0, ly - 38, w, 76);
          ctx.strokeStyle = 'rgba(16,185,129,0.5)';
          ctx.beginPath();
          ctx.moveTo(0, ly + 38);
          ctx.lineTo(w, ly + 38);
          ctx.stroke();
        }

        const obstacles = (s.obstacles as Array<{ lane: number; x: number; kind: string }>) ?? [];
        for (const obs of obstacles) {
          const ly = laneYs[obs.lane] ?? 300;
          if (obs.kind === 'star') {
            ctx.fillStyle = '#fbbf24';
            ctx.beginPath();
            ctx.arc(obs.x, ly, 14 + Math.sin(timeSec * 6) * 2, 0, Math.PI * 2);
            ctx.fill();
          } else if (obs.kind === 'shield') {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(obs.x, ly, 15, 0, Math.PI * 2);
            ctx.stroke();
          } else if (obs.kind === 'ramp') {
            ctx.fillStyle = '#22d3ee';
            ctx.beginPath();
            ctx.moveTo(obs.x - 22, ly + 34);
            ctx.lineTo(obs.x + 22, ly + 34);
            ctx.lineTo(obs.x + 22, ly + 2);
            ctx.closePath();
            ctx.fill();
          } else {
            ctx.fillStyle = '#f43f5e';
            ctx.fillRect(obs.x - 12, ly - 16, 24, 50);
            ctx.fillStyle = '#fda4af';
            ctx.fillRect(obs.x - 8, ly - 12, 16, 8);
          }
        }

        const runners = (s.runners as Array<{ name: string; color: string; lane: number; x: number; jumpY: number; lives: number; sprintTimer: number; shield?: boolean; invulnTimer: number; combo?: number }>) ?? [];
        for (const r of runners) {
          const ly = (laneYs[r.lane] ?? 300) - r.jumpY;
          const anim: CharacterAnimState =
            r.lives <= 0 ? 'lose' : r.invulnTimer > 0.6 ? 'hit' : r.jumpY > 8 ? 'jump' : r.sprintTimer > 0 ? 'run' : 'walk';
          drawSpriteFromSheet(ctx, 'mech', r.color, anim, timeSec, r.x, ly + 4, 1.08, 0);
          if (r.shield) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.arc(r.x, ly + 4, 34, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (r.sprintTimer > 0 && Math.random() < 0.45) {
            vfx.emitBurst(r.x - 24, ly + 8, '#22d3ee', 2, 90, 3, 0);
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(`${r.name} ♥${r.lives}${(r.combo ?? 0) > 1 ? ` x${r.combo}` : ''}`, r.x - 28, ly - 32);
        }
      } else if (snap.gameId === 'pixel-soccer') {
        const sA = Number(s.scoreA ?? 0);
        const sB = Number(s.scoreB ?? 0);
        if (sA > prevScoresRef.current.a || sB > prevScoresRef.current.b) {
          vfx.addShake(14);
          vfx.emitBurst(sA > prevScoresRef.current.a ? 950 : 50, 300, '#fbbf24', 38, 360, 6, 180);
          vfx.emitRing(sA > prevScoresRef.current.a ? 950 : 50, 300, '#22d3ee', 160, 0.7);
          vfx.emitPopup(500, 260, 'GOOOOL!', '#fbbf24', 1.4);
          prevScoresRef.current.a = sA;
          prevScoresRef.current.b = sB;
        }

        // Stadium turf + floodlight vignette
        ctx.fillStyle = '#064e3b';
        ctx.fillRect(40, 40, w - 80, h - 80);
        ctx.fillStyle = 'rgba(16,185,129,0.14)';
        for (let sx = 40; sx < w - 80; sx += 92) {
          ctx.fillRect(sx, 40, 46, h - 80);
        }
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 3;
        ctx.strokeRect(40, 40, w - 80, h - 80);
        ctx.beginPath();
        ctx.moveTo(w / 2, 40);
        ctx.lineTo(w / 2, h - 40);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(w / 2, h / 2, 72, 0, Math.PI * 2);
        ctx.stroke();
        // Penalty boxes
        ctx.strokeRect(40, 175, 110, 250);
        ctx.strokeRect(w - 150, 175, 110, 250);

        // Glowing goals
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(24, 210, 16, 180);
        ctx.fillStyle = '#a855f7';
        ctx.fillRect(w - 40, 210, 16, 180);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px Space Grotesk, sans-serif';
        ctx.fillText(`${sA}  :  ${sB}`, w / 2 - 42, 30);

        const ai = s.aiKeeper as { x: number; y: number; animState?: CharacterAnimState } | null;
        if (ai) {
          drawSpriteFromSheet(ctx, 'soccer', '#94a3b8', ai.animState ?? 'idle', timeSec, ai.x, ai.y, 1.05, Math.PI);
        }

        const athletes = (s.athletes as Array<{ name: string; color: string; x: number; y: number; facing?: number; animState?: CharacterAnimState }>) ?? [];
        for (const a of athletes) {
          drawSpriteFromSheet(ctx, 'soccer', a.color, a.animState ?? 'idle', timeSec, a.x, a.y, 1.08, a.facing ?? 0);
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(a.name, a.x - 20, a.y - 34);
        }

        const ball = (s.ball as { x: number; y: number }) ?? { x: 500, y: 300 };
        ballTrailRef.current.unshift({ x: ball.x, y: ball.y });
        if (ballTrailRef.current.length > 10) ballTrailRef.current.pop();
        ballTrailRef.current.forEach((pt, idx) => {
          ctx.fillStyle = `rgba(34,211,238,${0.32 * (1 - idx / 10)})`;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, 11 * (1 - idx / 12), 0, Math.PI * 2);
          ctx.fill();
        });

        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (snap.gameId === 'basket-clash') {
        ctx.fillStyle = '#451a03';
        ctx.fillRect(40, 40, w - 80, h - 80);
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 3;
        ctx.strokeRect(40, 40, w - 80, h - 80);
        ctx.strokeStyle = 'rgba(251,146,60,0.45)';
        ctx.beginPath();
        ctx.arc(840, 300, 480, Math.PI * 0.65, Math.PI * 1.35);
        ctx.stroke();

        const hoop = (s.hoop as { x: number; y: number }) ?? { x: 840, y: 240 };
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(hoop.x + 22, hoop.y - 45, 10, 90);
        ctx.strokeStyle = '#f97316';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(hoop.x - 22, hoop.y);
        ctx.lineTo(hoop.x + 22, hoop.y);
        ctx.stroke();

        const players = (s.players as Array<{ name: string; color: string; x: number; y: number; charging: boolean; chargePower: number; animState?: CharacterAnimState }>) ?? [];
        for (const p of players) {
          drawSpriteFromSheet(ctx, 'basket', p.color, p.animState ?? 'idle', timeSec, p.x, p.y, 1.08, 0);
          if (p.charging) {
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(p.x - 24, p.y - 44, 48, 8);
            ctx.fillStyle = p.chargePower > 0.6 && p.chargePower < 0.9 ? '#10b981' : '#f59e0b';
            ctx.fillRect(p.x - 24, p.y - 44, 48 * p.chargePower, 8);
          }
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(p.name, p.x - 20, p.y + 38);
        }

        const shots = (s.shots as Array<{ x: number; y: number }>) ?? [];
        for (const sh of shots) {
          if (Math.random() < 0.5) vfx.emitBurst(sh.x, sh.y, '#fb923c', 1, 40, 3, 20);
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(sh.x, sh.y, 12, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (snap.gameId === 'volley-party') {
        const grad = ctx.createLinearGradient(0, 0, 0, 530);
        grad.addColorStop(0, '#0f172a');
        grad.addColorStop(1, '#1e3a8a');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, w, 530);
        ctx.fillStyle = '#92400e';
        ctx.fillRect(0, 530, w, 70);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(494, 350, 12, 180);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px Space Grotesk, sans-serif';
        ctx.fillText(`${s.scoreL ?? 0}  :  ${s.scoreR ?? 0}`, w / 2 - 42, 38);

        const ai = s.aiBot as { x: number; y: number; animState?: CharacterAnimState } | null;
        if (ai) {
          drawSpriteFromSheet(ctx, 'volley', '#94a3b8', ai.animState ?? 'idle', timeSec, ai.x, ai.y, 1.15, Math.PI);
        }

        const players = (s.players as Array<{ name: string; color: string; x: number; y: number; side: string; animState?: CharacterAnimState }>) ?? [];
        for (const p of players) {
          drawSpriteFromSheet(
            ctx,
            'volley',
            p.color,
            p.animState ?? 'idle',
            timeSec,
            p.x,
            p.y,
            1.15,
            p.side === 'L' ? 0 : Math.PI
          );
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 12px sans-serif';
          ctx.fillText(p.name, p.x - 20, p.y - 38);
        }

        const ball = (s.ball as { x: number; y: number }) ?? { x: 260, y: 180 };
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(ball.x, ball.y, 16, 0, Math.PI * 2);
        ctx.fill();
      }

      vfx.render(ctx);
      ctx.restore();
    };

    renderLoop();
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <canvas
      ref={canvasRef}
      width={1000}
      height={600}
      style={{
        width: '100%',
        maxHeight: '68vh',
        aspectRatio: '1000 / 600',
        borderRadius: 18,
        border: '1px solid rgba(99,102,241,0.35)',
        background: '#070b1a',
      }}
    />
  );
}
