import { useEffect, useRef } from 'react';
import type { CharacterAnimState, GameSnapshot, Language } from '../../shared/types.js';
import { drawSpriteFromSheet } from './SpriteSheetEngine.js';

export function ActionCreativeCanvas({ snapshot, lang }: { snapshot: GameSnapshot; lang: Language }) {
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

    if (snapshot.gameId === 'mini-arena') {
      // Tactical cyber arena floor grid
      ctx.strokeStyle = 'rgba(239,68,68,0.12)';
      ctx.lineWidth = 1.5;
      for (let gx = 40; gx < w - 40; gx += 60) {
        ctx.beginPath();
        ctx.moveTo(gx, 36);
        ctx.lineTo(gx, h - 36);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 3;
      ctx.strokeRect(36, 36, w - 72, h - 72);

      const pillars = (s.pillars as Array<{ x: number; y: number; r: number }>) ?? [];
      for (const pil of pillars) {
        ctx.fillStyle = '#1e293b';
        ctx.beginPath();
        ctx.arc(pil.x, pil.y, pil.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      const orbs = (s.orbs as Array<{ x: number; y: number }>) ?? [];
      for (const o of orbs) {
        ctx.fillStyle = '#10b981';
        ctx.beginPath();
        ctx.arc(o.x, o.y, 12 + Math.sin(timeSec * 5) * 2, 0, Math.PI * 2);
        ctx.fill();
      }

      const projectiles = (s.projectiles as Array<{ x: number; y: number; color: string }>) ?? [];
      for (const pr of projectiles) {
        ctx.fillStyle = pr.color;
        ctx.beginPath();
        ctx.arc(pr.x, pr.y, 7, 0, Math.PI * 2);
        ctx.fill();
      }

      const fighters = (s.fighters as Array<{ name: string; color: string; x: number; y: number; aimX?: number; hp: number; alive: boolean; shieldTimer: number; animState?: CharacterAnimState }>) ?? [];
      for (const f of fighters) {
        drawSpriteFromSheet(
          ctx,
          'gladiator',
          f.color,
          f.alive ? (f.animState ?? 'idle') : 'lose',
          timeSec,
          f.x,
          f.y,
          1.05,
          (f.aimX ?? 1) < 0 ? Math.PI : 0
        );
        if (!f.alive) continue;
        if (f.shieldTimer > 0.6) {
          ctx.strokeStyle = '#22d3ee';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(f.x, f.y, 32, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(f.x - 22, f.y - 40, 44, 6);
        ctx.fillStyle = '#10b981';
        ctx.fillRect(f.x - 22, f.y - 40, (44 * f.hp) / 100, 6);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(f.name, f.x - 20, f.y + 38);
      }
      return;
    }

    if (snapshot.gameId === 'last-platform') {
      const tiles = (s.tiles as Array<{ x: number; y: number; state: string }>) ?? [];
      for (const t of tiles) {
        if (t.state === 'gone') continue;
        ctx.fillStyle = t.state === 'warning' ? '#f43f5e' : '#312e81';
        ctx.strokeStyle = '#a855f7';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const ang = (Math.PI / 3) * i;
          const px = t.x + Math.cos(ang) * 38;
          const py = t.y + Math.sin(ang) * 38;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      const players = (s.players as Array<{ name: string; color: string; x: number; y: number; ix?: number; iy?: number; alive: boolean; jumpZ: number; bumpCd?: number }>) ?? [];
      for (const p of players) {
        if (!p.alive) continue;
        const moving = Math.hypot(p.ix ?? 0, p.iy ?? 0) > 0.15;
        const anim: CharacterAnimState =
          p.jumpZ > 6 ? 'jump' : (p.bumpCd ?? 0) > 0.7 ? 'attack' : moving ? 'run' : 'idle';
        drawSpriteFromSheet(
          ctx,
          'parkour',
          p.color,
          anim,
          timeSec,
          p.x,
          p.y - p.jumpZ * 0.45,
          1.0,
          (p.ix ?? 0) < -0.2 ? Math.PI : 0
        );
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(p.name, p.x - 20, p.y - 34 - p.jumpZ * 0.45);
      }
      return;
    }

    if (snapshot.gameId === 'dodge-masters') {
      ctx.strokeStyle = '#14b8a6';
      ctx.lineWidth = 3;
      ctx.strokeRect(30, 30, w - 60, h - 60);

      const stars = (s.stars as Array<{ x: number; y: number }>) ?? [];
      for (const st of stars) {
        ctx.fillStyle = '#fbbf24';
        ctx.beginPath();
        ctx.arc(st.x, st.y, 13 + Math.sin(timeSec * 6) * 2, 0, Math.PI * 2);
        ctx.fill();
      }
      const hazards = (s.hazards as Array<{ x: number; y: number; r: number }>) ?? [];
      for (const hz of hazards) {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(hz.x, hz.y, hz.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fda4af';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
      const players = (s.players as Array<{ name: string; color: string; x: number; y: number; ix?: number; iy?: number; lives: number; dashTimer?: number; invuln?: number }>) ?? [];
      for (const p of players) {
        const moving = Math.hypot(p.ix ?? 0, p.iy ?? 0) > 0.15;
        const anim: CharacterAnimState =
          p.lives <= 0
            ? 'lose'
            : (p.invuln ?? 0) > 0.7
            ? 'hit'
            : (p.dashTimer ?? 0) > 0.2 || moving
            ? 'run'
            : 'idle';
        drawSpriteFromSheet(
          ctx,
          'ninja',
          p.color,
          anim,
          timeSec,
          p.x,
          p.y,
          1.0,
          (p.ix ?? 0) < -0.2 ? Math.PI : 0
        );
        if (p.lives <= 0) continue;
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${p.name} ♥${p.lives}`, p.x - 24, p.y - 34);
      }
      return;
    }

    if (snapshot.gameId === 'draw-and-guess') {
      const strokes = (s.strokes as Array<{ points: Array<{ x: number; y: number }>; color: string; size: number }>) ?? [];
      for (const st of strokes) {
        if (st.points.length === 0) continue;
        ctx.strokeStyle = st.color;
        ctx.lineWidth = st.size * 1.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        st.points.forEach((p, idx) => {
          if (idx === 0) ctx.moveTo(p.x * w, p.y * h);
          else ctx.lineTo(p.x * w, p.y * h);
        });
        ctx.stroke();
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = 'bold 18px Space Grotesk, sans-serif';
      const drawerName = String(s.drawerName ?? '');
      const revealed = s.revealedWord as string | null;
      const wordLen = Number(s.wordLength ?? 5);
      const label = revealed
        ? `${lang === 'es' ? 'Palabra:' : 'Word:'} ${revealed}`
        : `${lang === 'es' ? 'Dibuja:' : 'Artist:'} ${drawerName} · ${'_ '.repeat(wordLen)}`;
      ctx.fillText(label, 28, 36);
      return;
    }

    if (snapshot.gameId === 'doodle-race') {
      const checkpoints = (s.checkpoints as Array<{ x: number; y: number }>) ?? [];
      if (checkpoints.length > 1) {
        ctx.strokeStyle = 'rgba(34,211,238,0.35)';
        ctx.lineWidth = 6;
        ctx.setLineDash([12, 8]);
        ctx.beginPath();
        checkpoints.forEach((cp, idx) => {
          if (idx === 0) ctx.moveTo(cp.x * w, cp.y * h);
          else ctx.lineTo(cp.x * w, cp.y * h);
        });
        ctx.stroke();
        ctx.setLineDash([]);
        for (const cp of checkpoints) {
          ctx.fillStyle = '#22d3ee';
          ctx.beginPath();
          ctx.arc(cp.x * w, cp.y * h, 10, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      const playerStrokes = (s.playerStrokes as Record<string, Array<{ x: number; y: number }>>) ?? {};
      const colors = ['#22d3ee', '#a855f7', '#f59e0b', '#f43f5e'];
      Object.values(playerStrokes).forEach((pts, idx) => {
        if (pts.length < 2) return;
        ctx.strokeStyle = colors[idx % colors.length];
        ctx.lineWidth = 5;
        ctx.beginPath();
        pts.forEach((p, i) => {
          if (i === 0) ctx.moveTo(p.x * w, p.y * h);
          else ctx.lineTo(p.x * w, p.y * h);
        });
        ctx.stroke();
      });
    }
  }, [snapshot, lang]);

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
