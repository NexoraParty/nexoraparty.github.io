import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { CharacterAnimState, ControllerPromptState } from '../../shared/types.js';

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
  facing: number;
  dashTimer: number;
  kickTimer: number;
  hitTimer: number;
  animState: CharacterAnimState;
}

export class PixelSoccerGame extends BaseGameSession {
  private athletes = new Map<string, SoccerPlayer>();
  private ball = { x: 500, y: 300, vx: 0, vy: 0, spin: 0 };
  private scoreA = 0;
  private scoreB = 0;
  private goalFreeze = 0;
  private lastTouchId: string | null = null;
  private aiKeeper = { x: 910, y: 300, vy: 130, animState: 'idle' as CharacterAnimState };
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
        facing: team === 'A' ? 0 : Math.PI,
        dashTimer: 0,
        kickTimer: 0,
        hitTimer: 0,
        animState: 'idle',
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const a = this.athletes.get(playerId);
    if (!a) return;
    if (input.kind === 'move') {
      a.ix = input.x;
      a.iy = input.y;
      if (Math.hypot(input.x, input.y) > 0.15) {
        a.facing = Math.atan2(input.y, input.x);
      }
    } else if (input.kind === 'button' && input.pressed) {
      if (input.action === 'kick' || input.action === 'action') {
        a.kickTimer = 0.28;
        const dist = Math.hypot(this.ball.x - a.x, this.ball.y - a.y);
        if (dist < 60) {
          const ang = Math.atan2(this.ball.y - a.y, this.ball.x - a.x);
          this.ball.vx = Math.cos(ang) * 610;
          this.ball.vy = Math.sin(ang) * 610;
          this.ball.spin = (Math.random() - 0.5) * 8;
          this.lastTouchId = a.id;
          this.callbacks.sendHaptic(a.id, 'tap');
          this.callbacks.broadcastSfx('hit');
        }
      } else if (input.action === 'dash' || input.action === 'sprint') {
        if (a.dashTimer <= 0) {
          a.dashTimer = 0.65;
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
        this.ball = { x: 500, y: 300, vx: 0, vy: 0, spin: 0 };
        for (const a of this.athletes.values()) a.animState = 'idle';
      }
      return;
    }

    for (const a of this.athletes.values()) {
      if (a.dashTimer > 0) a.dashTimer = Math.max(0, a.dashTimer - dt);
      if (a.kickTimer > 0) a.kickTimer = Math.max(0, a.kickTimer - dt);
      if (a.hitTimer > 0) a.hitTimer = Math.max(0, a.hitTimer - dt);

      const speed = a.dashTimer > 0 ? 350 : 230;
      a.vx = a.ix * speed;
      a.vy = a.iy * speed;
      a.x = Math.max(50, Math.min(950, a.x + a.vx * dt));
      a.y = Math.max(50, Math.min(550, a.y + a.vy * dt));

      const moveMag = Math.hypot(a.ix, a.iy);
      if (a.hitTimer > 0) a.animState = 'hit';
      else if (a.kickTimer > 0) a.animState = 'attack';
      else if (a.dashTimer > 0.15) a.animState = 'run';
      else if (moveMag > 0.55) a.animState = 'run';
      else if (moveMag > 0.12) a.animState = 'walk';
      else a.animState = 'idle';

      const dist = Math.hypot(this.ball.x - a.x, this.ball.y - a.y);
      if (dist < 34) {
        const ang = Math.atan2(this.ball.y - a.y, this.ball.x - a.x);
        this.ball.vx = Math.cos(ang) * 300 + a.vx * 0.7;
        this.ball.vy = Math.sin(ang) * 300 + a.vy * 0.7;
        this.ball.x = a.x + Math.cos(ang) * 35;
        this.ball.y = a.y + Math.sin(ang) * 35;
        this.lastTouchId = a.id;
      }
    }

    if (!this.hasHumanTeamB) {
      this.aiKeeper.y += (this.ball.y - this.aiKeeper.y) * Math.min(1, dt * 3.4);
      this.aiKeeper.y = Math.max(200, Math.min(400, this.aiKeeper.y));
      this.aiKeeper.animState = Math.abs(this.ball.y - this.aiKeeper.y) > 8 ? 'walk' : 'idle';
      if (Math.hypot(this.ball.x - this.aiKeeper.x, this.ball.y - this.aiKeeper.y) < 34) {
        this.ball.vx = -440;
        this.ball.vy = (this.ball.y - this.aiKeeper.y) * 4;
        this.aiKeeper.animState = 'attack';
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
        a.animState = 'win';
        const bonus = a.id === this.lastTouchId ? 120 : 80;
        this.room.scores.addPoints(a.id, bonus, { objective: true });
        this.callbacks.sendHaptic(a.id, 'score');
      } else {
        a.animState = 'lose';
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
  jumpTimer: number;
  hitTimer: number;
  winTimer: number;
  animState: CharacterAnimState;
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
        jumpTimer: 0,
        hitTimer: 0,
        winTimer: 0,
        animState: 'idle',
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
        p.jumpTimer = 0.4;
        for (const other of this.players.values()) {
          if (other.id !== p.id && Math.hypot(other.x - p.x, other.y - p.y) < 95 && other.charging) {
            other.charging = false;
            other.chargePower = 0;
            other.hitTimer = 0.5;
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
    p.jumpTimer = 0.45;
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
      if (p.jumpTimer > 0) p.jumpTimer = Math.max(0, p.jumpTimer - dt);
      if (p.hitTimer > 0) p.hitTimer = Math.max(0, p.hitTimer - dt);
      if (p.winTimer > 0) p.winTimer = Math.max(0, p.winTimer - dt);

      if (p.charging) p.chargePower = Math.min(1, p.chargePower + dt * 1.15);
      p.x = Math.max(70, Math.min(680, p.x + p.ix * 215 * dt));
      p.y = Math.max(160, Math.min(520, p.y + p.iy * 215 * dt));

      const mag = Math.hypot(p.ix, p.iy);
      if (p.hitTimer > 0) p.animState = 'hit';
      else if (p.winTimer > 0) p.animState = 'win';
      else if (p.jumpTimer > 0) p.animState = 'jump';
      else if (p.charging) p.animState = 'attack';
      else if (mag > 0.5) p.animState = 'run';
      else if (mag > 0.1) p.animState = 'walk';
      else p.animState = 'idle';
    }

    for (const s of this.shots) {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 620 * dt;
      if (Math.hypot(s.x - this.hoop.x, s.y - this.hoop.y) < 34) {
        const shooter = this.players.get(s.playerId);
        const pts = shooter && shooter.x < 340 ? 90 : 60;
        if (shooter) shooter.winTimer = 0.8;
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

/**
 * MANDATORY FLAGSHIP 3D MOTION GAME:
 * Table Tennis Motion 3D (Tenis de Mesa con Movimiento Real)
 * Uses 3D meters space:
 * - Table width X in [-0.76, +0.76]
 * - Table length Z in [-1.37, +1.37] (Side L = z < 0, Side R = z > 0)
 * - Table surface Y = 0, Net at Z = 0, height = 0.16
 */
interface TableTennisPaddle {
  id: string;
  name: string;
  color: string;
  side: 'L' | 'R';
  x: number;
  y: number;
  z: number;
  pitch: number;
  roll: number;
  swingPower: number;
  swingDirX: number;
  swingDirY: number;
  swingWindowTimer: number;
  hitCooldown: number;
  source: 'imu' | 'touch';
}

export class MiniTennisGame extends BaseGameSession {
  private paddles = new Map<string, TableTennisPaddle>();
  private aiPaddle: TableTennisPaddle = {
    id: 'ai_bot',
    name: 'NEX-BOT 3D',
    color: '#94a3b8',
    side: 'R',
    x: 0,
    y: 0.24,
    z: 1.44,
    pitch: -0.18,
    roll: 0,
    swingPower: 0.9,
    swingDirX: 0,
    swingDirY: 0,
    swingWindowTimer: 0,
    hitCooldown: 0,
    source: 'imu',
  };
  private ball = {
    x: 0,
    y: 0.32,
    z: -0.85,
    vx: 0.15,
    vy: 1.1,
    vz: 2.8,
    spinX: 0,
    spinY: 0,
    lastHitterSide: 'L' as 'L' | 'R',
    bouncesOnTargetSide: 0,
  };
  private scoreL = 0;
  private scoreR = 0;
  private rallyCount = 0;
  private hasRightPlayer = false;
  private pointFreezeTimer = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('mini-tennis', room, callbacks, 30);
    this.timeRemainingSec = 120;
  }

  protected onStart(): void {
    const list = this.room.players.getAll();
    this.hasRightPlayer = list.length >= 2;
    list.forEach((p, idx) => {
      const side: 'L' | 'R' = idx % 2 === 0 ? 'L' : 'R';
      this.paddles.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        side,
        x: idx > 1 ? (idx % 2 === 0 ? -0.3 : 0.3) : 0,
        y: 0.24,
        z: side === 'L' ? -1.44 : 1.44,
        pitch: 0,
        roll: 0,
        swingPower: 0,
        swingDirX: 0,
        swingDirY: 0,
        swingWindowTimer: 0,
        hitCooldown: 0,
        source: 'imu',
      });
    });
    this.serveBall('L');
  }

  private serveBall(fromSide: 'L' | 'R'): void {
    const dir = fromSide === 'L' ? 1 : -1;
    this.ball = {
      x: (Math.random() - 0.5) * 0.35,
      y: 0.34,
      z: fromSide === 'L' ? -0.95 : 0.95,
      vx: (Math.random() - 0.5) * 0.45,
      vy: 1.05,
      vz: dir * 2.7,
      spinX: 0,
      spinY: 0,
      lastHitterSide: fromSide,
      bouncesOnTargetSide: 0,
    };
    this.rallyCount = 0;
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const pad = this.paddles.get(playerId);
    if (!pad) return;

    if (input.kind === 'racket_imu') {
      pad.x = Math.max(-0.85, Math.min(0.85, input.x * 0.85));
      pad.y = Math.max(0.08, Math.min(0.62, 0.26 + input.y * 0.26));
      pad.pitch = input.pitch;
      pad.roll = input.roll;
      pad.source = input.source;

      if (input.isSwing && input.swingPower > 0.15) {
        pad.swingPower = Math.max(pad.swingPower, input.swingPower);
        pad.swingDirX = input.swingDirX;
        pad.swingDirY = input.swingDirY;
        pad.swingWindowTimer = 0.28;
      }
      return;
    }

    if (input.kind === 'move') {
      pad.x = Math.max(-0.85, Math.min(0.85, input.x * 0.85));
      pad.y = Math.max(0.08, Math.min(0.62, 0.26 - input.y * 0.24));
      pad.roll = input.x * 0.55;
    } else if (input.kind === 'button' && input.pressed) {
      pad.swingPower = 1.1;
      pad.swingDirX = pad.roll * 0.5;
      pad.swingDirY = 0.2;
      pad.swingWindowTimer = 0.3;
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.pointFreezeTimer > 0) {
      this.pointFreezeTimer -= dt;
      if (this.pointFreezeTimer <= 0) {
        this.serveBall(this.scoreL <= this.scoreR ? 'L' : 'R');
      }
      return;
    }

    // Update paddle timers & check collisions
    for (const pad of this.paddles.values()) {
      if (pad.swingWindowTimer > 0) pad.swingWindowTimer = Math.max(0, pad.swingWindowTimer - dt);
      if (pad.hitCooldown > 0) pad.hitCooldown = Math.max(0, pad.hitCooldown - dt);
      this.checkPaddleStrike(pad);
    }

    if (!this.hasRightPlayer) {
      if (this.aiPaddle.hitCooldown > 0) this.aiPaddle.hitCooldown = Math.max(0, this.aiPaddle.hitCooldown - dt);
      if (this.aiPaddle.swingWindowTimer > 0) this.aiPaddle.swingWindowTimer = Math.max(0, this.aiPaddle.swingWindowTimer - dt);
      const trackX = Math.max(-0.78, Math.min(0.78, this.ball.x));
      const trackY = Math.max(0.14, Math.min(0.55, this.ball.y));
      this.aiPaddle.x += (trackX - this.aiPaddle.x) * Math.min(1, dt * 6.5);
      this.aiPaddle.y += (trackY - this.aiPaddle.y) * Math.min(1, dt * 6.5);
      this.aiPaddle.roll = -this.aiPaddle.x * 0.35;
      this.aiPaddle.swingDirX = -this.aiPaddle.x * 0.35;
      this.aiPaddle.swingPower = 0.95;
      this.checkPaddleStrike(this.aiPaddle, true);
    }

    // 3D ball physics with gravity and spin Magnus curve
    this.ball.vy -= 9.8 * dt;
    this.ball.vx += this.ball.spinX * 0.35 * dt;
    this.ball.vy += this.ball.spinY * 0.45 * dt;

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z += this.ball.vz * dt;

    // Table surface bounce
    const overTable = Math.abs(this.ball.x) <= 0.78 && Math.abs(this.ball.z) <= 1.38;
    if (overTable && this.ball.y <= 0.025 && this.ball.vy < 0) {
      this.ball.y = 0.025;
      this.ball.vy = Math.abs(this.ball.vy) * 0.86;
      const bounceSide: 'L' | 'R' = this.ball.z < 0 ? 'L' : 'R';
      if (bounceSide !== this.ball.lastHitterSide) {
        this.ball.bouncesOnTargetSide += 1;
        this.callbacks.broadcastSfx('tap');
        if (this.ball.bouncesOnTargetSide >= 2) {
          this.awardPoint(this.ball.lastHitterSide);
          return;
        }
      } else {
        // Bounced on own side before crossing net -> fault
        this.awardPoint(this.ball.lastHitterSide === 'L' ? 'R' : 'L');
        return;
      }
    }

    // Net collision at Z=0, Y <= 0.165
    if (Math.abs(this.ball.z) < 0.035 && this.ball.y < 0.165 && Math.abs(this.ball.x) <= 0.84) {
      this.ball.vz *= -0.32;
      this.ball.vy = 0.6;
      this.ball.z = this.ball.z >= 0 ? 0.04 : -0.04;
      this.callbacks.broadcastSfx('hit');
    }

    // Floor / out-of-bounds scoring
    if (this.ball.y < -0.55 || Math.abs(this.ball.z) > 2.25 || Math.abs(this.ball.x) > 1.7) {
      if (this.ball.bouncesOnTargetSide >= 1) {
        this.awardPoint(this.ball.lastHitterSide);
      } else {
        this.awardPoint(this.ball.lastHitterSide === 'L' ? 'R' : 'L');
      }
      return;
    }

    if (this.scoreL >= 7 || this.scoreR >= 7 || this.timeRemainingSec <= 0) {
      this.endGame({
        es: `Table Tennis Motion 3D finalizado: ${this.scoreL} - ${this.scoreR}`,
        en: `Table Tennis Motion 3D final: ${this.scoreL} - ${this.scoreR}`,
      });
    }
  }

  private checkPaddleStrike(pad: TableTennisPaddle, isAi = false): void {
    if (pad.hitCooldown > 0) return;
    const movingTowardSide = pad.side === 'L' ? this.ball.vz < 0 : this.ball.vz > 0;
    if (!movingTowardSide) return;

    const dz = Math.abs(this.ball.z - pad.z);
    const dx = Math.abs(this.ball.x - pad.x);
    const dy = Math.abs(this.ball.y - pad.y);

    if (dz < 0.24 && dx < 0.28 && dy < 0.28) {
      pad.hitCooldown = 0.26;
      const forwardDir = pad.side === 'L' ? 1 : -1;
      const hasActiveSwing = isAi || pad.swingWindowTimer > 0;
      const power = hasActiveSwing ? Math.min(2.1, 1.05 + pad.swingPower * 0.72) : 0.85;

      const aimX = Math.max(-1.3, Math.min(1.3, pad.roll * 1.35 + pad.swingDirX * 1.25));
      const liftY = Math.max(1.25, Math.min(2.7, 1.75 + pad.pitch * 0.85 + pad.swingDirY * 0.7));

      this.ball.vz = forwardDir * (2.65 * power + Math.min(1.2, this.rallyCount * 0.08));
      this.ball.vx = aimX;
      this.ball.vy = liftY;
      this.ball.spinX = pad.roll * 1.4;
      this.ball.spinY = hasActiveSwing ? -pad.swingPower * 0.6 : 0;
      this.ball.z = pad.z + forwardDir * 0.25;
      this.ball.lastHitterSide = pad.side;
      this.ball.bouncesOnTargetSide = 0;
      this.rallyCount += 1;

      if (!isAi) {
        const pts = hasActiveSwing ? 25 : 12;
        this.room.scores.addPoints(pad.id, pts, { objective: true });
        this.callbacks.sendHaptic(pad.id, hasActiveSwing ? 'score' : 'tap');
      } else {
        pad.swingWindowTimer = 0.22;
      }
      this.callbacks.broadcastSfx('hit');
      pad.swingPower = 0;
    }
  }

  private awardPoint(side: 'L' | 'R'): void {
    if (side === 'L') this.scoreL += 1;
    else this.scoreR += 1;
    this.pointFreezeTimer = 1.1;
    this.callbacks.broadcastSfx('score');

    for (const pad of this.paddles.values()) {
      if (pad.side === side) {
        this.room.scores.addPoints(pad.id, 90, { objective: true });
        this.callbacks.sendHaptic(pad.id, 'score');
      } else {
        this.callbacks.sendHaptic(pad.id, 'error');
      }
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pad of this.paddles.values()) {
      prompts[pad.id] = {
        layout: 'racket_motion',
        role: pad.side === 'L' ? 'team_a' : 'team_b',
        customData: {
          side: pad.side,
          rallyCount: this.rallyCount,
          scoreL: this.scoreL,
          scoreR: this.scoreR,
        },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      paddles: Array.from(this.paddles.values()),
      aiPaddle: this.hasRightPlayer ? null : this.aiPaddle,
      ball: this.ball,
      scoreL: this.scoreL,
      scoreR: this.scoreR,
      rallyCount: this.rallyCount,
    };
  }
}

export class VolleyPartyGame extends BaseGameSession {
  private players = new Map<
    string,
    {
      id: string;
      name: string;
      color: string;
      side: 'L' | 'R';
      x: number;
      y: number;
      vy: number;
      ix: number;
      spikeTimer: number;
      animState: CharacterAnimState;
    }
  >();
  private ball = { x: 260, y: 180, vx: 180, vy: -80 };
  private scoreL = 0;
  private scoreR = 0;
  private aiBot = { x: 760, y: 490, animState: 'idle' as CharacterAnimState };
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
        animState: 'idle',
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

      if (p.spikeTimer > 0) p.animState = 'attack';
      else if (p.y < 485) p.animState = 'jump';
      else if (Math.abs(p.ix) > 0.5) p.animState = 'run';
      else if (Math.abs(p.ix) > 0.1) p.animState = 'walk';
      else p.animState = 'idle';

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
      this.aiBot.animState = Math.abs(targetX - this.aiBot.x) > 10 ? 'walk' : 'idle';
      if (Math.hypot(this.ball.x - this.aiBot.x, this.ball.y - this.aiBot.y) < 48) {
        this.ball.vx = -290;
        this.ball.vy = -470;
        this.ball.y = this.aiBot.y - 50;
        this.aiBot.animState = 'attack';
      }
    }

    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.vy += 580 * dt;

    if (this.ball.x < 30 || this.ball.x > 970) {
      this.ball.x = Math.max(30, Math.min(970, this.ball.x));
      this.ball.vx *= -0.9;
    }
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
        p.animState = 'win';
        this.room.scores.addPoints(p.id, 90, { objective: true });
        this.callbacks.sendHaptic(p.id, 'score');
      } else {
        p.animState = 'lose';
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
