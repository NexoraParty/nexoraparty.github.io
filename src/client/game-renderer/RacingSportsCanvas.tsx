import { useEffect, useRef } from 'react';
import type { GameSnapshot } from '../../shared/types.js';

export function RacingSportsCanvas({ snapshot }: { snapshot: GameSnapshot }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#070b1a';
    ctx.fillRect(0, 0, w, h);

    const s = snapshot.state;

    if (
      snapshot.gameId === 'party-racing' ||
      snapshot.gameId === 'kart-chaos' ||
      snapshot.gameId === 'neon-drift'
    ) {
      // Circuit asphalt & neon inner island
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 4;
      ctx.strokeRect(32, 32, w - 64, h - 64);

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.ellipse(500, 300, 220, 90, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = snapshot.gameId === 'neon-drift' ? '#ec4899' : '#22d3ee';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Finish line
      ctx.fillStyle = '#f8fafc';
      for (let i = 0; i < 6; i += 1) {
        ctx.fillStyle = i % 2 === 0 ? '#ffffff' : '#0f172a';
        ctx.fillRect(492, 42 + i * 28, 16, 28);
      }

      const boostPads = (s.boostPads as Array<{ x: number; y: number }>) ?? [];
      for (const pad of boostPads) {
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.arc(pad.x, pad.y, 18, 0, Math.PI * 2);
        ctx.fill();
      }

      const itemBoxes = (s.itemBoxes as Array<{ x: number; y: number }>) ?? [];
      for (const box of itemBoxes) {
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(box.x - 14, box.y - 14, 28, 28);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText('?', box.x - 4, box.y + 6);
      }

      const cars = (s.cars as Array<{ name: string; color: string; x: number; y: number; angle: number; lap: number; boostTimer: number; shieldTimer: number }>) ?? [];
      for (const car of cars) {
        ctx.save();
        ctx.translate(car.x, car.y);
        ctx.rotate(car.angle);
        ctx.fillStyle = car.color;
        ctx.fillRect(-18, -11, 36, 22);
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(4, -7, 9, 14);
        if (car.boostTimer > 0) {
          ctx.fillStyle = '#22d3ee';
          ctx.fillRect(-26, -5, 8, 10);
        }
        if (car.shieldTimer > 0) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(0, 0, 26, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${car.name} (L${Math.min(3, car.lap)})`, car.x - 28, car.y - 20);
      }
      return;
    }

    if (snapshot.gameId === 'obstacle-rush') {
      const laneYs = [170, 300, 430];
      for (const ly of laneYs) {
        ctx.strokeStyle = 'rgba(99,102,241,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, ly + 40);
        ctx.lineTo(w, ly + 40);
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
          ctx.moveTo(obs.x - 20, ly + 36);
          ctx.lineTo(obs.x + 20, ly + 36);
          ctx.lineTo(obs.x + 20, ly + 6);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(obs.x - 14, ly - 10, 28, 46);
        }
      }

      const runners = (s.runners as Array<{ name: string; color: string; lane: number; x: number; jumpY: number; lives: number }>) ?? [];
      for (const r of runners) {
        const ly = (laneYs[r.lane] ?? 300) - r.jumpY;
        ctx.fillStyle = r.lives > 0 ? r.color : '#475569';
        ctx.beginPath();
        ctx.arc(r.x, ly + 12, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(`${r.name} ♥${r.lives}`, r.x - 28, ly - 14);
      }
      return;
    }

    if (snapshot.gameId === 'pixel-soccer') {
      // Field
      ctx.fillStyle = '#064e3b';
      ctx.fillRect(40, 40, w - 80, h - 80);
      ctx.strokeStyle = 'rgba(255,255,255,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, w - 80, h - 80);
      ctx.beginPath();
      ctx.moveTo(w / 2, 40);
      ctx.lineTo(w / 2, h - 40);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(w / 2, h / 2, 72, 0, Math.PI * 2);
      ctx.stroke();

      // Goals
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(26, 210, 14, 180);
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(w - 40, 210, 14, 180);

      // Scoreboard
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px Space Grotesk, sans-serif';
      ctx.fillText(`${s.scoreA ?? 0}  :  ${s.scoreB ?? 0}`, w / 2 - 42, 30);

      const ai = s.aiKeeper as { x: number; y: number } | null;
      if (ai) {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(ai.x, ai.y, 20, 0, Math.PI * 2);
        ctx.fill();
      }

      const athletes = (s.athletes as Array<{ name: string; color: string; x: number; y: number }>) ?? [];
      for (const a of athletes) {
        ctx.fillStyle = a.color;
        ctx.beginPath();
        ctx.arc(a.x, a.y, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(a.name, a.x - 20, a.y - 26);
      }

      const ball = (s.ball as { x: number; y: number }) ?? { x: 500, y: 300 };
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 13, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (snapshot.gameId === 'basket-clash') {
      ctx.fillStyle = '#271408';
      ctx.fillRect(40, 40, w - 80, h - 80);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, w - 80, h - 80);

      const hoop = (s.hoop as { x: number; y: number }) ?? { x: 840, y: 240 };
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(hoop.x + 22, hoop.y - 45, 10, 90);
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(hoop.x - 22, hoop.y);
      ctx.lineTo(hoop.x + 22, hoop.y);
      ctx.stroke();

      const players = (s.players as Array<{ name: string; color: string; x: number; y: number; charging: boolean; chargePower: number }>) ?? [];
      for (const p of players) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 22, 0, Math.PI * 2);
        ctx.fill();
        if (p.charging) {
          ctx.fillStyle = '#1e293b';
          ctx.fillRect(p.x - 24, p.y - 38, 48, 8);
          ctx.fillStyle = p.chargePower > 0.6 && p.chargePower < 0.9 ? '#10b981' : '#f59e0b';
          ctx.fillRect(p.x - 24, p.y - 38, 48 * p.chargePower, 8);
        }
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(p.name, p.x - 20, p.y + 38);
      }

      const shots = (s.shots as Array<{ x: number; y: number; color: string }>) ?? [];
      for (const sh of shots) {
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(sh.x, sh.y, 12, 0, Math.PI * 2);
        ctx.fill();
      }
      return;
    }

    if (snapshot.gameId === 'mini-tennis') {
      ctx.fillStyle = '#14532d';
      ctx.fillRect(40, 40, w - 80, h - 80);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3;
      ctx.strokeRect(40, 40, w - 80, h - 80);
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(w / 2, 40);
      ctx.lineTo(w / 2, h - 40);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px Space Grotesk, sans-serif';
      ctx.fillText(`${s.scoreL ?? 0}  :  ${s.scoreR ?? 0}`, w / 2 - 42, 30);

      const ai = s.aiRacket as { x: number; y: number } | null;
      if (ai) {
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(ai.x - 8, ai.y - 46, 16, 92);
      }

      const rackets = (s.rackets as Array<{ name: string; color: string; x: number; y: number; swingTimer: number }>) ?? [];
      for (const r of rackets) {
        ctx.fillStyle = r.swingTimer > 0 ? '#fde047' : r.color;
        ctx.fillRect(r.x - 9, r.y - 48, 18, 96);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(r.name, r.x - 20, r.y - 56);
      }

      const ball = (s.ball as { x: number; y: number }) ?? { x: 500, y: 300 };
      ctx.fillStyle = '#bef264';
      ctx.beginPath();
      ctx.arc(ball.x, ball.y, 11, 0, Math.PI * 2);
      ctx.fill();
      return;
    }

    if (snapshot.gameId === 'volley-party') {
      // Sky + sand court
      ctx.fillStyle = '#0c1938';
      ctx.fillRect(0, 0, w, 530);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(0, 530, w, 70);
      // Net
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(494, 350, 12, 180);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px Space Grotesk, sans-serif';
      ctx.fillText(`${s.scoreL ?? 0}  :  ${s.scoreR ?? 0}`, w / 2 - 42, 38);

      const ai = s.aiBot as { x: number; y: number } | null;
      if (ai) {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath();
        ctx.arc(ai.x, ai.y, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      const players = (s.players as Array<{ name: string; color: string; x: number; y: number }>) ?? [];
      for (const p of players) {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, 26, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 12px sans-serif';
        ctx.fillText(p.name, p.x - 20, p.y - 34);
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
