import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState } from '../../shared/types.js';

interface SoccerPlayer {
  id: string;
  name: string;
  color: string;
  team: 'A' | 'B';
  x: number;
  y: number;
  vx: number;
  vy: number;
  ix: number;
  iy: number;
  dashTimer: number;
}

export class PixelSoccerGame extends BaseGameSession {
  private athletes = new Map<string, SoccerPlayer>();
  private ball = { x: 500, y: 300, vx: 0, vy: 0 };
  private scoreA = 0;
  private scoreB = 0;
  private goalFreeze = 0;
  private lastTouchId: string | null = null;
  private aiKeeper = { x: 910, y: 300, vy: 130 };
  private hasHumanTeamB = false;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('pixel-soccer', room, callbacks, 40);
    this.timeRemainingSec = 90;
  }

  protected onStart(): void {
    const list = this.room.players.getAll();
    this.hasHumanTeamB = list.length >= 2;
    list.forEach((p, idx) => {
      const team: 'A' | 'B' = idx % 2 === 0 ? 'A' : 'B';
      this.athletes.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        team,
        x: team === 'A' ? 260 : 740,
        y: 220 + (idx > 1 ? 140 : 0),
        vx: 0,
        vy: 0,
        ix: 0,
        iy: 0,
        dashTimer: 0,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const a = this.athletes.get(playerId);
    if (!a) return;
    if (input.kind === 'move') {
      a.ix = input.x;
      a.iy = input.y;
    } else if (input.kind === 'button' && input.pressed) {
      if (input.action === 'kick' || input.action === 'action') {
        const dist = Math.hypot(this.ball.x - a.x, this.ball.y - a.y);
        if (dist < 56) {
          const ang = Math.atan2(this.ball.y - a.y, this.ball.x - a.x);
          this.ball.vx = Math.cos(ang) * 580;
          this.ball.vy = Math.sin(ang) * 580;
          this.lastTouchId = a.id;
          this.callbacks.sendHaptic(a.id, 'tap');
          this.callbacks.broadcastSfx('hit');
        }
      } else if (input.action === 'dash' || input.action === 'sprint') {
        if (a.dashTimer <= 0) {
          a.dashTimer = 0.6;
          this.callbacks.sendHaptic(a.id, 'tap');
        }
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.goalFreeze > 0) {
      this.goalFreeze -= dt;
      if (this.goalFreeze <= 0) {
        this.ball = { x: 500, y: 300, vx: 0, vy: 0 };
      }
      return;
    }

    for (const a of this.athletes.values()) {
      if (a.dashTimer > 0) a.dashTimer = Math.max(0, a.dashTimer - dt);
      const speed = a.dashTimer > 0 ? 340 : 225;
      a.vx = a.ix * speed;
      a.vy = a.iy * speed;
      a.x = Math.max(50, Math.min(950, a.x + a.vx * dt));
      a.y = Math.max(50, Math.min(550, a.y + a.vy * dt));

      const dist = Math.hypot(this.ball.x - a.x, this.ball.y - a.y);
      if (dist < 34) {
        const ang = Math.atan2(this.ball.y - a.y, this.ball.x - a.x);
        this.ball.vx = Math.cos(ang) * 290 + a.vx * 0.7;
        this.ball.vy = Math.sin(ang) * 290 + a.vy * 0.7;
        this.ball.x = a.x + Math.cos(ang) * 35;
        this.ball.y = a.y + Math.sin(ang) * 35;
        this.lastTouchId = a.id;
      }
    }

    if (!this.hasHumanTeamB) {
      this.aiKeeper.y += (this.ball.y - this.aiKeeper.y) * Math.min(1, dt * 3.2);
      this.aiKeeper.y = Math.max(200, Math.min(400, this.aiKeeper.y));
      if (Math.hypot(this.ball.x - this.aiKeeper.x, this.ball.y - this.aiKeeper.y) < 34) {
        this.ball.vx = -420;
        this.ball.vy = (this.ball.y - this.aiKeeper.y) * 4;
      }
    }

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.vx *= Math.pow(0.45, dt);
    this.ball.vy *= Math.pow(0.45, dt);

    if (this.ball.y < 55 || this.ball.y > 545) {
      this.ball.y = Math.max(55, Math.min(545, this.ball.y));
      this.ball.vy *= -0.85;
    }

    const inGoalMouth = this.ball.y > 210 && this.ball.y < 390;
    if (this.ball.x < 45 && inGoalMouth) {
      this.scoreB += 1;
      this.onGoal('B');
    } else if (this.ball.x > 955 && inGoalMouth) {
      this.scoreA += 1;
      this.onGoal('A');
    } else if (this.ball.x < 45 || this.ball.x > 955) {
      this.ball.x = Math.max(45, Math.min(955, this.ball.x));
      this.ball.vx *= -0.85;
    }

    if (this.timeRemainingSec <= 0) {
      this.endGame({
        es: `Final del partido: Equipo A ${this.scoreA} - ${this.scoreB} Equipo B`,
        en: `Full time: Team A ${this.scoreA} - ${this.scoreB} Team B`,
      });
    }
  }

  private onGoal(scoringTeam: 'A' | 'B'): void {
    this.goalFreeze = 1.6;
    this.callbacks.broadcastSfx('score');
    for (const a of this.athletes.values()) {
      if (a.team === scoringTeam) {
        const bonus = a.id === this.lastTouchId ? 120 : 80;
        this.room.scores.addPoints(a.id, bonus, { objective: true });
        this.callbacks.sendHaptic(a.id, 'score');
      } else {
        this.callbacks.sendHaptic(a.id, 'hit');
      }
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const a of this.athletes.values()) {
      prompts[a.id] = {
        layout: 'sports_pad',
        role: a.team === 'A' ? 'team_a' : 'team_b',
        customData: { mode: 'pixel-soccer', primaryAction: 'kick', secondaryAction: 'dash' },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      athletes: Array.from(this.athletes.values()),
      ball: this.ball,
      scoreA: this.scoreA,
      scoreB: this.scoreB,
      goalFreeze: this.goalFreeze > 0,
      aiKeeper: this.hasHumanTeamB ? null : this.aiKeeper,
    };
  }
}

interface BasketPlayer {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  ix: number;
  iy: number;
  charging: boolean;
  chargePower: number;
  cooldown: number;
}

export class BasketClashGame extends BaseGameSession {
  private players = new Map<string, BasketPlayer>();
  private hoop = { x: 840, y: 240, dir: 1 };
  private shots: Array<{ id: number; playerId: string; x: number; y: number; vx: number; vy: number; color: string }> = [];
  private nextShotId = 1;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('basket-clash', room, callbacks, 40);
    this.timeRemainingSec = 75;
  }

  protected onStart(): void {
    this.room.players.getAll().forEach((p, idx) => {
      this.players.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        x: 200 + idx * 90,
        y: 380,
        ix: 0,
        iy: 0,
        charging: false,
        chargePower: 0,
        cooldown: 0,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const p = this.players.get(playerId);
    if (!p) return;
    if (input.kind === 'move') {
      p.ix = input.x;
      p.iy = input.y;
    } else if (input.kind === 'button') {
      if (input.action === 'shoot' || input.action === 'action') {
        if (input.pressed && p.cooldown <= 0) {
          p.charging = true;
          p.chargePower = 0;
        } else if (!input.pressed && p.charging) {
          p.charging = false;
          this.releaseShot(p);
        }
      } else if (input.action === 'block' && input.pressed && p.cooldown <= 0) {
        p.cooldown = 0.8;
        for (const other of this.players.values()) {
          if (other.id !== p.id && Math.hypot(other.x - p.x, other.y - p.y) < 90 && other.charging) {
            other.charging = false;
            other.chargePower = 0;
            this.room.scores.addPoints(p.id, 30, { objective: true });
            this.callbacks.sendHaptic(p.id, 'score');
            this.callbacks.sendHaptic(other.id, 'hit');
          }
        }
      }
    }
  }

  private releaseShot(p: BasketPlayer): void {
    p.cooldown = 0.7;
    const dx = this.hoop.x - p.x;
    const dy = this.hoop.y - p.y;
    const sweetSpot = 1 - Math.abs(p.chargePower - 0.75);
    const accuracyBoost = Math.max(0.2, sweetSpot);
    const speed = 520 + p.chargePower * 260;
    const ang = Math.atan2(dy - 140 * accuracyBoost, dx);
    this.shots.push({
      id: this.nextShotId++,
      playerId: p.id,
      x: p.x,
      y: p.y - 20,
      vx: Math.cos(ang) * speed,
      vy: Math.sin(ang) * speed - 120,
      color: p.color,
    });
    this.callbacks.sendHaptic(p.id, 'tap');
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    this.hoop.y += this.hoop.dir * 85 * dt;
    if (this.hoop.y > 310 || this.hoop.y < 140) this.hoop.dir *= -1;

    for (const p of this.players.values()) {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
      if (p.charging) {
        p.chargePower = Math.min(1, p.chargePower + dt * 1.15);
      }
      p.x = Math.max(70, Math.min(680, p.x + p.ix * 210 * dt));
      p.y = Math.max(160, Math.min(520, p.y + p.iy * 210 * dt));
    }

    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 620 * dt;
      if (Math.hypot(s.x - this.hoop.x, s.y - this.hoop.y) < 34) {
        const shooter = this.players.get(s.playerId);
        const pts = shooter && shooter.x < 340 ? 90 : 60; // 3-pointer vs 2-pointer
        this.room.scores.addPoints(s.playerId, pts, { objective: true });
        this.callbacks.sendHaptic(s.playerId, 'score');
        this.callbacks.broadcastSfx('score');
        s.y = 9999;
      }
    }
    this.shots = this.shots.filter((s) => s.y < 640 && s.x < 1040);

    if (this.timeRemainingSec <= 0) {
      this.endGame({
        es: '¡Tiempo cumplido en Basket Clash!',
        en: 'Buzzer beater! Basket Clash complete!',
      });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const p of this.players.values()) {
      prompts[p.id] = {
        layout: 'sports_pad',
        customData: { mode: 'basket-clash', primaryAction: 'shoot', secondaryAction: 'block', chargePower: p.chargePower },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      players: Array.from(this.players.values()),
      hoop: this.hoop,
      shots: this.shots,
    };
  }
}

export class MiniTennisGame extends BaseGameSession {
  private rackets = new Map<string, { id: string; name: string; color: string; side: 'L' | 'R'; x: number; y: number; iy: number; ix: number; swingTimer: number }>();
  private ball = { x: 500, y: 300, vx: 320, vy: 110 };
  private scoreL = 0;
  private scoreR = 0;
  private aiRacket = { x: 900, y: 300 };
  private hasRightPlayer = false;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('mini-tennis', room, callbacks, 33);
    this.timeRemainingSec = 90;
  }

  protected onStart(): void {
    const list = this.room.players.getAll();
    this.hasRightPlayer = list.length >= 2;
    list.forEach((p, idx) => {
      const side: 'L' | 'R' = idx % 2 === 0 ? 'L' : 'R';
      this.rackets.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        side,
        x: side === 'L' ? 110 : 890,
        y: 220 + (idx > 1 ? 150 : 0),
        ix: 0,
        iy: 0,
        swingTimer: 0,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const r = this.rackets.get(playerId);
    if (!r) return;
    if (input.kind === 'move') {
      r.ix = input.x;
      r.iy = input.y;
    } else if (input.kind === 'button' && input.pressed) {
      if (input.action === 'swing' || input.action === 'action') {
        r.swingTimer = 0.28;
        this.callbacks.sendHaptic(r.id, 'tap');
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;

    for (const r of this.rackets.values()) {
      if (r.swingTimer > 0) r.swingTimer = Math.max(0, r.swingTimer - dt);
      r.y = Math.max(70, Math.min(530, r.y + r.iy * 340 * dt));
      const minX = r.side === 'L' ? 60 : 540;
      const maxX = r.side === 'L' ? 460 : 940;
      r.x = Math.max(minX, Math.min(maxX, r.x + r.ix * 240 * dt));

      if (Math.abs(this.ball.x - r.x) < 28 && Math.abs(this.ball.y - r.y) < 58) {
        const power = r.swingTimer > 0 ? 1.25 : 1.04;
        const dir = r.side === 'L' ? 1 : -1;
        this.ball.vx = dir * Math.min(680, Math.max(300, Math.abs(this.ball.vx) * power));
        this.ball.vy = (this.ball.y - r.y) * 5.2;
        this.ball.x = r.x + dir * 30;
        this.room.scores.addPoints(r.id, 15, { objective: true });
        this.callbacks.sendHaptic(r.id, 'tap');
        this.callbacks.broadcastSfx('hit');
      }
    }

    if (!this.hasRightPlayer) {
      this.aiRacket.y += (this.ball.y - this.aiRacket.y) * Math.min(1, dt * 4.5);
      if (Math.abs(this.ball.x - this.aiRacket.x) < 26 && Math.abs(this.ball.y - this.aiRacket.y) < 58 && this.ball.vx > 0) {
        this.ball.vx = -Math.min(620, Math.abs(this.ball.vx) * 1.04);
        this.ball.vy = (this.ball.y - this.aiRacket.y) * 4.5;
        this.callbacks.broadcastSfx('hit');
      }
    }

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    if (this.ball.y < 50 || this.ball.y > 550) {
      this.ball.y = Math.max(50, Math.min(550, this.ball.y));
      this.ball.vy *= -1;
    }

    if (this.ball.x < 30) {
      this.scoreR += 1;
      this.awardSide('R');
      this.resetBall(1);
    } else if (this.ball.x > 970) {
      this.scoreL += 1;
      this.awardSide('L');
      this.resetBall(-1);
    }

    if (this.scoreL >= 7 || this.scoreR >= 7 || this.timeRemainingSec <= 0) {
      this.endGame({
        es: `Marcador final: ${this.scoreL} - ${this.scoreR}`,
        en: `Final score: ${this.scoreL} - ${this.scoreR}`,
      });
    }
  }

  private awardSide(side: 'L' | 'R'): void {
    this.callbacks.broadcastSfx('score');
    for (const r of this.rackets.values()) {
      if (r.side === side) {
        this.room.scores.addPoints(r.id, 80, { objective: true });
        this.callbacks.sendHaptic(r.id, 'score');
      }
    }
  }

  private resetBall(dir: number): void {
    this.ball = { x: 500, y: 300, vx: dir * 320, vy: (Math.random() - 0.5) * 180 };
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const r of this.rackets.values()) {
      prompts[r.id] = {
        layout: 'sports_pad',
        customData: { mode: 'mini-tennis', primaryAction: 'swing', secondaryAction: 'swing' },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      rackets: Array.from(this.rackets.values()),
      aiRacket: this.hasRightPlayer ? null : this.aiRacket,
      ball: this.ball,
      scoreL: this.scoreL,
      scoreR: this.scoreR,
    };
  }
}

export class VolleyPartyGame extends BaseGameSession {
  private players = new Map<string, { id: string; name: string; color: string; side: 'L' | 'R'; x: number; y: number; vy: number; ix: number; spikeTimer: number }>();
  private ball = { x: 260, y: 180, vx: 180, vy: -80 };
  private scoreL = 0;
  private scoreR = 0;
  private aiBot = { x: 760, y: 490 };
  private hasRight = false;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('volley-party', room, callbacks, 33);
    this.timeRemainingSec = 90;
  }

  protected onStart(): void {
    const list = this.room.players.getAll();
    this.hasRight = list.length >= 2;
    list.forEach((p, idx) => {
      const side: 'L' | 'R' = idx % 2 === 0 ? 'L' : 'R';
      this.players.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        side,
        x: side === 'L' ? 240 : 760,
        y: 490,
        vy: 0,
        ix: 0,
        spikeTimer: 0,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const p = this.players.get(playerId);
    if (!p) return;
    if (input.kind === 'move') {
      p.ix = input.x;
    } else if (input.kind === 'button' && input.pressed) {
      if (input.action === 'jump' && p.y >= 488) {
        p.vy = -520;
        this.callbacks.sendHaptic(p.id, 'tap');
        this.callbacks.broadcastSfx('jump');
      } else if (input.action === 'spike' || input.action === 'action') {
        p.spikeTimer = 0.25;
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;

    for (const p of this.players.values()) {
      if (p.spikeTimer > 0) p.spikeTimer = Math.max(0, p.spikeTimer - dt);
      const minX = p.side === 'L' ? 60 : 535;
      const maxX = p.side === 'L' ? 465 : 940;
      p.x = Math.max(minX, Math.min(maxX, p.x + p.ix * 300 * dt));
      if (p.y < 490 || p.vy < 0) {
        p.y += p.vy * dt;
        p.vy += 1250 * dt;
        if (p.y >= 490) {
          p.y = 490;
          p.vy = 0;
        }
      }

      if (Math.hypot(this.ball.x - p.x, this.ball.y - p.y) < 46) {
        const dir = p.side === 'L' ? 1 : -1;
        this.ball.vx = dir * (p.spikeTimer > 0 ? 440 : 250) + (this.ball.x - p.x) * 3;
        this.ball.vy = p.spikeTimer > 0 ? -360 : -460;
        this.ball.y = p.y - 48;
        this.room.scores.addPoints(p.id, 15, { objective: true });
        this.callbacks.sendHaptic(p.id, 'tap');
        this.callbacks.broadcastSfx('hit');
      }
    }

    if (!this.hasRight) {
      const targetX = this.ball.x > 500 ? this.ball.x : 750;
      this.aiBot.x += (targetX - this.aiBot.x) * Math.min(1, dt * 3.8);
      this.aiBot.x = Math.max(545, Math.min(930, this.aiBot.x));
      if (Math.hypot(this.ball.x - this.aiBot.x, this.ball.y - this.aiBot.y) < 48) {
        this.ball.vx = -290;
        this.ball.vy = -470;
        this.ball.y = this.aiBot.y - 50;
      }
    }

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.vy += 580 * dt;

    if (this.ball.x < 30 || this.ball.x > 970) {
      this.ball.x = Math.max(30, Math.min(970, this.ball.x));
      this.ball.vx *= -0.9;
    }
    // Central net at x=500, y=350..530
    if (Math.abs(this.ball.x - 500) < 18 && this.ball.y > 350) {
      this.ball.vx *= -0.9;
      this.ball.x = this.ball.x < 500 ? 480 : 520;
    }

    if (this.ball.y > 520) {
      if (this.ball.x < 500) {
        this.scoreR += 1;
        this.awardSide('R');
        this.ball = { x: 740, y: 180, vx: -170, vy: -80 };
      } else {
        this.scoreL += 1;
        this.awardSide('L');
        this.ball = { x: 260, y: 180, vx: 170, vy: -80 };
      }
      this.callbacks.broadcastSfx('score');
    }

    if (this.scoreL >= 7 || this.scoreR >= 7 || this.timeRemainingSec <= 0) {
      this.endGame({
        es: `Volley Party finalizado: ${this.scoreL} - ${this.scoreR}`,
        en: `Volley Party finished: ${this.scoreL} - ${this.scoreR}`,
      });
    }
  }

  private awardSide(side: 'L' | 'R'): void {
    for (const p of this.players.values()) {
      if (p.side === side) {
        this.room.scores.addPoints(p.id, 90, { objective: true });
        this.callbacks.sendHaptic(p.id, 'score');
      }
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const p of this.players.values()) {
      prompts[p.id] = {
        layout: 'sports_pad',
        customData: { mode: 'volley-party', primaryAction: 'jump', secondaryAction: 'spike' },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      players: Array.from(this.players.values()),
      aiBot: this.hasRight ? null : this.aiBot,
      ball: this.ball,
      scoreL: this.scoreL,
      scoreR: this.scoreR,
    };
  }
}
