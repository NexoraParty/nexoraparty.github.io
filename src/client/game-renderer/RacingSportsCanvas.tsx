import { useEffect, useRef } from 'react';
import type { CharacterAnimState, GameSnapshot } from '../../shared/types.js';
import { drawSpriteFromSheet } from './SpriteSheetEngine.js';

export function RacingSportsCanvas({ snapshot }: { snapshot: GameSnapshot }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const timeSec = performance.now() / 1000;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#070b1a';
    ctx.fillRect(0, 0, w, h);

    const s = snapshot.state;

    if (snapshot.gameId === 'obstacle-rush') {
      const laneYs = [170, 300, 430];
      // Parallax speed lines
      const offset = (timeSec * 320) % 80;
      ctx.strokeStyle = 'rgba(34,211,238,0.14)';
      ctx.lineWidth = 2;
      for (let gx = -offset; gx < w; gx += 80) {
        ctx.beginPath();
        ctx.moveTo(gx, 90);
        ctx.lineTo(gx, 520);
        ctx.stroke();
      }
      for (const ly of laneYs) {
        ctx.fillStyle = 'rgba(15,23,42,0.75)';
        ctx.fillRect(0, ly - 38, w, 76);
        ctx.strokeStyle = 'rgba(16,185,129,0.45)';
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
          ctx.arc(obs.x, ly, 14, 0, Math.PI * 2);
          ctx.fill();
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
          ctx.fillRect(obs.x - 12, ly - 14, 24, 48);
          ctx.fillStyle = '#fda4af';
          ctx.fillRect(obs.x - 8, ly - 10, 16, 8);
        }
      }

      const runners = (s.runners as Array<{ name: string; color: string; lane: number; x: number; jumpY: number; lives: number; sprintTimer: number; invulnTimer: number }>) ?? [];
      for (const r of runners) {
        const ly = (laneYs[r.lane] ?? 300) - r.jumpY;
        const anim: CharacterAnimState =
          r.lives <= 0 ? 'lose' : r.invulnTimer > 0.6 ? 'hit' : r.jumpY > 8 ? 'jump' : r.sprintTimer > 0 ? 'run' : 'walk';
        drawSpriteFromSheet(ctx, 'mech', r.color, anim, timeSec, r.x, ly + 4, 1.05, 0);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${r.name} ♥${r.lives}`, r.x - 28, ly - 32);
      }
      return;
    }

    if (snapshot.gameId === 'pixel-soccer') {
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(40, 40, w - 80, h - 80);
      // Grass stripes
      ctx.fillStyle = 'rgba(16,185,129,0.12)';
      for (let sx = 40; sx < w - 80; sx += 92) {
        ctx.fillRect(sx, 40, 46, h - 80);
      }
      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, w - 80, h - 80);
      ctx.beginPath();
      ctx.moveTo(w / 2, 40);
      ctx.lineTo(w / 2, h - 40);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 72, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(26, 210, 14, 180);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(w - 40, 210, 14, 180);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px Space Grotesk, sans-serif';
      ctx.fillText(`${s.scoreA ?? 0}  :  ${s.scoreB ?? 0}`, w / 2 - 42, 30);

      const ai = s.aiKeeper as { x: number; y: number; animState?: CharacterAnimState } | null;
      if (ai) {
        drawSpriteFromSheet(ctx, 'soccer', '#94a3b8', ai.animState ?? 'idle', timeSec, ai.x, ai.y, 1.0, Math.PI);
      }

      const athletes = (s.athletes as Array<{ name: string; color: string; x: number; y: number; facing?: number; animState?: CharacterAnimState }>) ?? [];
      for (const a of athletes) {
        drawSpriteFromSheet(ctx, 'soccer', a.color, a.animState ?? 'idle', timeSec, a.x, a.y, 1.05, a.facing ?? 0);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(a.name, a.x - 20, a.y - 34);
      }

      const ball = (s.ball as { x: number; y: number }) ?? { x: 500, y: 300 };
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(ball.x, ball.y + 12, 12, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#0f172a';
      ctx.lineWidth = 2;
      ctx.stroke();
      return;
    }

    if (snapshot.gameId === 'basket-clash') {
      ctx.fillStyle = '#451a03';
      ctx.fillRect(40, 40, w - 80, h - 80);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, w - 80, h - 80);
      // 3-point arc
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
        drawSpriteFromSheet(ctx, 'basket', p.color, p.animState ?? 'idle', timeSec, p.x, p.y, 1.05, 0);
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
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (snapshot.gameId === 'volley-party') {
      ctx.fillStyle = '#0c1938';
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
  }, [snapshot]);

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
