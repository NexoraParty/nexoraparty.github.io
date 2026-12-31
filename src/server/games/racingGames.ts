import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState, LocalizedText } from '../../shared/types.js';

interface CarEntity {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  angle: number;
  speed: number;
  steerInput: number;
  throttle: boolean;
  brake: boolean;
  driftHeld: boolean;
  lap: number;
  checkpointIdx: number;
  finished: boolean;
  finishOrder: number;
  boostTimer: number;
  shieldTimer: number;
  stunTimer: number;
  nitro: number; // 0..100
  item: 'boost' | 'shield' | 'emp' | 'magnet' | null;
  driftScorePool: number;
  driftMultiplier: number;
  totalProgress: number;
  rank: number;
}

const WAYPOINTS = [
  { x: 500, y: 120 },
  { x: 820, y: 150 },
  { x: 880, y: 310 },
  { x: 760, y: 460 },
  { x: 500, y: 470 },
  { x: 220, y: 450 },
  { x: 120, y: 300 },
  { x: 200, y: 140 },
];

const BOOST_PADS = [
  { x: 640, y: 132 },
  { x: 500, y: 470 },
  { x: 140, y: 240 },
];

const TRACK_HAZARDS = [
  { x: 790, y: 210, r: 22 },
  { x: 340, y: 460, r: 22 },
];

const ITEM_BOXES = [
  { id: 0, x: 350, y: 128, respawnAt: 0 },
  { id: 1, x: 845, y: 240, respawnAt: 0 },
  { id: 2, x: 630, y: 465, respawnAt: 0 },
  { id: 3, x: 165, y: 375, respawnAt: 0 },
];

export class CircuitRacingGame extends BaseGameSession {
  private cars = new Map<string, CarEntity>();
  private finishCount = 0;
  private itemBoxes = ITEM_BOXES.map((b) => ({ ...b }));
  private empWaves: Array<{ id: number; x: number; y: number; color: string; age: number }> = [];
  private nextWaveId = 1;
  private eventBanner: LocalizedText | null = null;
  private eventBannerTimer = 0;
  private readonly mode: 'party-racing' | 'kart-chaos' | 'neon-drift';

  constructor(
    gameId: 'party-racing' | 'kart-chaos' | 'neon-drift',
    room: RoomRuntime,
    callbacks: GameRuntimeCallbacks
  ) {
    super(gameId, room, callbacks, 45);
    this.mode = gameId;
    this.maxRounds = gameId === 'neon-drift' ? 1 : 3;
    this.timeRemainingSec = gameId === 'neon-drift' ? 75 : 95;
  }

  protected onStart(): void {
    const players = this.room.players.getAll();
    players.forEach((p, idx) => {
      const startX = 430 - idx * 38;
      const startY = idx % 2 === 0 ? 105 : 142;
      this.cars.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        x: startX,
        y: startY,
        angle: 0,
        speed: 0,
        steerInput: 0,
        throttle: false,
        brake: false,
        driftHeld: false,
        lap: 1,
        checkpointIdx: 0,
        finished: false,
        finishOrder: 0,
        boostTimer: 0,
        shieldTimer: 0,
        stunTimer: 0,
        nitro: 60,
        item: this.mode === 'kart-chaos' ? 'boost' : null,
        driftScorePool: 0,
        driftMultiplier: 1,
        totalProgress: 0,
        rank: idx + 1,
      });
    });
  }

  private setBanner(es: string, en: string): void {
    this.eventBanner = { es, en };
    this.eventBannerTimer = 2.0;
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const car = this.cars.get(playerId);
    if (!car) return;

    if (input.kind === 'move') {
      car.steerInput = Math.max(-1, Math.min(1, input.x));
      if (input.y < -0.25) {
        car.throttle = true;
        car.brake = false;
      } else if (input.y > 0.35) {
        car.throttle = false;
        car.brake = true;
      }
    } else if (input.kind === 'button') {
      if (input.action === 'throttle') car.throttle = input.pressed;
      if (input.action === 'brake') car.brake = input.pressed;
      if (input.action === 'nitro' && input.pressed && car.nitro >= 45) {
        car.nitro = Math.max(0, car.nitro - 50);
        car.boostTimer = 1.65;
        this.callbacks.sendHaptic(car.id, 'tap');
        this.callbacks.broadcastSfx('boost');
      }
      if (input.action === 'drift') {
        if (car.driftHeld && !input.pressed && car.driftScorePool > 5) {
          const pts = Math.round(car.driftScorePool * car.driftMultiplier);
          this.room.scores.addPoints(car.id, pts, { objective: true });
          car.boostTimer = 1.15;
          car.nitro = Math.min(100, car.nitro + 25);
          this.setBanner(`${car.name}: DRIFT +${pts}!`, `${car.name}: DRIFT +${pts}!`);
          car.driftScorePool = 0;
          car.driftMultiplier = 1;
          this.callbacks.sendHaptic(car.id, 'score');
          this.callbacks.broadcastSfx('score');
        }
        car.driftHeld = input.pressed;
      }
      if (input.action === 'item' && input.pressed && this.mode === 'kart-chaos' && car.item) {
        this.activateItem(car);
      }
    }
  }

  private activateItem(car: CarEntity): void {
    const item = car.item;
    car.item = null;
    if (item === 'boost') {
      car.boostTimer = 2.4;
      this.callbacks.sendHaptic(car.id, 'tap');
      this.callbacks.broadcastSfx('boost');
      this.setBanner(`${car.name} TURBO PLASMA!`, `${car.name} PLASMA BOOST!`);
    } else if (item === 'shield') {
      car.shieldTimer = 4.5;
      this.callbacks.sendHaptic(car.id, 'tap');
      this.setBanner(`${car.name} ESCUDO ACTIVO`, `${car.name} SHIELD UP`);
    } else if (item === 'magnet') {
      car.boostTimer = 1.5;
      car.nitro = 100;
      this.room.scores.addPoints(car.id, 35, { objective: true });
      this.callbacks.sendHaptic(car.id, 'score');
    } else if (item === 'emp') {
      this.callbacks.broadcastSfx('hit');
      this.empWaves.push({ id: this.nextWaveId++, x: car.x, y: car.y, color: car.color, age: 0 });
      this.setBanner(`${car.name} PULSO PEM!`, `${car.name} EMP SHOCKWAVE!`);
      for (const other of this.cars.values()) {
        if (other.id === car.id) continue;
        const dist = Math.hypot(other.x - car.x, other.y - car.y);
        if (dist < 250 && other.shieldTimer <= 0) {
          other.stunTimer = 1.6;
          other.speed *= 0.35;
          this.room.scores.addPoints(car.id, 50, { objective: true });
          this.callbacks.sendHaptic(other.id, 'hit');
        }
      }
    }
  }

  protected onTick(dt: number, nowMs: number): void {
    this.timeRemainingSec -= dt;
    if (this.eventBannerTimer > 0) {
      this.eventBannerTimer -= dt;
      if (this.eventBannerTimer <= 0) this.eventBanner = null;
    }

    for (const w of this.empWaves) w.age += dt;
    this.empWaves = this.empWaves.filter((w) => w.age < 0.75);

    for (const box of this.itemBoxes) {
      if (box.respawnAt > 0 && nowMs >= box.respawnAt) {
        box.respawnAt = 0;
      }
    }

    for (const car of this.cars.values()) {
      if (car.finished) continue;

      if (car.boostTimer > 0) car.boostTimer = Math.max(0, car.boostTimer - dt);
      if (car.shieldTimer > 0) car.shieldTimer = Math.max(0, car.shieldTimer - dt);
      if (car.stunTimer > 0) car.stunTimer = Math.max(0, car.stunTimer - dt);
      car.nitro = Math.min(100, car.nitro + dt * 9);

      const maxSpeed = car.boostTimer > 0 ? 395 : car.stunTimer > 0 ? 115 : 280;
      const accel = car.boostTimer > 0 ? 500 : 320;
      if (car.throttle) {
        car.speed = Math.min(maxSpeed, car.speed + accel * dt);
      } else if (car.brake) {
        car.speed = Math.max(-95, car.speed - 380 * dt);
      } else {
        car.speed *= Math.pow(0.25, dt);
      }

      const turnRate = (car.driftHeld ? 3.55 : 2.7) * (Math.abs(car.speed) > 15 ? 1 : 0.35);
      car.angle += car.steerInput * turnRate * dt;

      car.x += Math.cos(car.angle) * car.speed * dt;
      car.y += Math.sin(car.angle) * car.speed * dt;

      // Wall & infield bounds
      let hitWall = false;
      if (car.x < 45 || car.x > 955 || car.y < 45 || car.y > 555) {
        car.x = Math.max(45, Math.min(955, car.x));
        car.y = Math.max(45, Math.min(555, car.y));
        car.speed *= 0.65;
        hitWall = true;
      }
      const dx = (car.x - 500) / 220;
      const dy = (car.y - 300) / 90;
      const ellDist = Math.hypot(dx, dy);
      if (ellDist < 1) {
        const push = 1.02 / Math.max(0.01, ellDist);
        car.x = 500 + dx * push * 220;
        car.y = 300 + dy * push * 90;
        car.speed *= 0.7;
        hitWall = true;
      }

      // Oil/barrier hazards
      for (const hz of TRACK_HAZARDS) {
        if (Math.hypot(car.x - hz.x, car.y - hz.y) < hz.r + 14 && car.shieldTimer <= 0 && car.stunTimer <= 0) {
          car.stunTimer = 0.75;
          car.speed *= 0.55;
          this.callbacks.sendHaptic(car.id, 'hit');
        }
      }

      if (hitWall) {
        if (this.mode === 'neon-drift') {
          car.driftScorePool = 0;
          car.driftMultiplier = 1;
        }
        this.callbacks.sendHaptic(car.id, 'hit');
      }

      for (const pad of BOOST_PADS) {
        if (Math.hypot(car.x - pad.x, car.y - pad.y) < 34) {
          if (car.boostTimer < 0.6) {
            car.boostTimer = 1.25;
            car.nitro = Math.min(100, car.nitro + 15);
            this.callbacks.sendHaptic(car.id, 'tap');
            this.callbacks.broadcastSfx('boost');
          }
        }
      }

      if (this.mode === 'kart-chaos' && !car.item) {
        for (const box of this.itemBoxes) {
          if (box.respawnAt === 0 && Math.hypot(car.x - box.x, car.y - box.y) < 34) {
            box.respawnAt = nowMs + 4000;
            const pool: Array<'boost' | 'shield' | 'emp' | 'magnet'> = ['boost', 'shield', 'emp', 'magnet'];
            car.item = pool[Math.floor(Math.random() * pool.length)];
            this.callbacks.sendHaptic(car.id, 'tap');
          }
        }
      }

      if (car.driftHeld && Math.abs(car.steerInput) > 0.25 && car.speed > 130) {
        car.driftScorePool += dt * (this.mode === 'neon-drift' ? 48 : 18);
        car.driftMultiplier = Math.min(5, +(car.driftMultiplier + dt * 0.5).toFixed(2));
      }

      const targetWp = WAYPOINTS[car.checkpointIdx];
      if (Math.hypot(car.x - targetWp.x, car.y - targetWp.y) < 95) {
        car.checkpointIdx += 1;
        car.totalProgress += 1;
        car.nitro = Math.min(100, car.nitro + 14);
        if (this.mode !== 'neon-drift') {
          this.room.scores.addPoints(car.id, 18, { objective: true });
        }
        if (car.checkpointIdx >= WAYPOINTS.length) {
          car.checkpointIdx = 0;
          car.lap += 1;
          this.setBanner(`${car.name} VUELTA ${Math.min(3, car.lap)}/3`, `${car.name} LAP ${Math.min(3, car.lap)}/3`);
          this.callbacks.sendHaptic(car.id, 'score');
          this.callbacks.broadcastSfx('score');
          if (this.mode !== 'neon-drift' && car.lap > 3) {
            car.finished = true;
            this.finishCount += 1;
            car.finishOrder = this.finishCount;
            const finishBonus = Math.max(60, 240 - (this.finishCount - 1) * 55);
            this.room.scores.addPoints(car.id, finishBonus, { objective: true });
          }
        }
      }
    }

    // Update live race ranks
    const sorted = Array.from(this.cars.values()).sort((a, b) => {
      if (a.finished && b.finished) return a.finishOrder - b.finishOrder;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    sorted.forEach((c, idx) => {
      c.rank = idx + 1;
    });

    const allFinished = this.cars.size > 0 && Array.from(this.cars.values()).every((c) => c.finished);
    if (allFinished || this.timeRemainingSec <= 0) {
      for (const car of this.cars.values()) {
        if (car.driftScorePool > 5) {
          this.room.scores.addPoints(car.id, Math.round(car.driftScorePool * car.driftMultiplier));
        }
      }
      this.endGame({
        es: '¡Bandera a cuadros! Clasificación final registrada.',
        en: 'Checkered flag! Final race standings locked.',
      });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const car of this.cars.values()) {
      prompts[car.id] = {
        layout: 'racing',
        customData: {
          mode: this.mode,
          lap: Math.min(3, car.lap),
          rank: car.rank,
          nitro: Math.round(car.nitro),
          item: car.item,
          driftMultiplier: car.driftMultiplier,
        },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      mode: this.mode,
      waypoints: WAYPOINTS,
      boostPads: BOOST_PADS,
      hazards: TRACK_HAZARDS,
      empWaves: this.empWaves,
      eventBanner: this.eventBanner,
      itemBoxes: this.mode === 'kart-chaos' ? this.itemBoxes.filter((b) => b.respawnAt === 0) : [],
      cars: Array.from(this.cars.values()),
    };
  }
}

interface RunnerEntity {
  id: string;
  name: string;
  color: string;
  lane: number;
  x: number;
  jumpY: number;
  vy: number;
  jumpsUsed: number;
  sprintTimer: number;
  shield: boolean;
  lives: number;
  distance: number;
  combo: number;
  invulnTimer: number;
}

interface ObstacleEntity {
  id: number;
  lane: number;
  x: number;
  kind: 'barrier' | 'ramp' | 'star' | 'shield';
}

export class ObstacleRushGame extends BaseGameSession {
  private runners = new Map<string, RunnerEntity>();
  private obstacles: ObstacleEntity[] = [];
  private nextObsId = 1;
  private spawnTimer = 0.7;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('obstacle-rush', room, callbacks, 45);
    this.timeRemainingSec = 60;
    this.maxRounds = 1;
  }

  protected onStart(): void {
    this.room.players.getAll().forEach((p, idx) => {
      this.runners.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        lane: idx % 3,
        x: 170 + idx * 14,
        jumpY: 0,
        vy: 0,
        jumpsUsed: 0,
        sprintTimer: 0,
        shield: false,
        lives: 4,
        distance: 0,
        combo: 0,
        invulnTimer: 0,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const r = this.runners.get(playerId);
    if (!r || r.lives <= 0) return;

    if (input.kind === 'move') {
      if (input.y < -0.48 && r.lane > 0) r.lane -= 1;
      else if (input.y > 0.48 && r.lane < 2) r.lane += 1;
    } else if (input.kind === 'gesture') {
      if (input.direction === 'up') r.lane = Math.max(0, r.lane - 1);
      if (input.direction === 'down') r.lane = Math.min(2, r.lane + 1);
    } else if (input.kind === 'button' && input.pressed) {
      if (input.action === 'up') r.lane = Math.max(0, r.lane - 1);
      if (input.action === 'down') r.lane = Math.min(2, r.lane + 1);
      if ((input.action === 'jump' || input.action === 'action') && r.jumpsUsed < 2) {
        r.vy = r.jumpsUsed === 0 ? 540 : 450;
        r.jumpsUsed += 1;
        this.callbacks.sendHaptic(r.id, 'tap');
        this.callbacks.broadcastSfx('jump');
      }
      if (input.action === 'dash' || input.action === 'sprint') {
        if (r.sprintTimer <= 0) {
          r.sprintTimer = 1.8;
          this.callbacks.sendHaptic(r.id, 'tap');
        }
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    this.spawnTimer -= dt;

    if (this.spawnTimer <= 0) {
      this.spawnTimer = 0.58 + Math.random() * 0.42;
      const lane = Math.floor(Math.random() * 3);
      const roll = Math.random();
      const kind: ObstacleEntity['kind'] =
        roll < 0.24 ? 'star' : roll < 0.34 ? 'shield' : roll < 0.5 ? 'ramp' : 'barrier';
      this.obstacles.push({ id: this.nextObsId++, lane, x: 1020, kind });
    }

    const scrollSpeed = 355 + (60 - this.timeRemainingSec) * 3.8;
    for (const obs of this.obstacles) {
      obs.x -= scrollSpeed * dt;
    }
    this.obstacles = this.obstacles.filter((o) => o.x > -60);

    let aliveCount = 0;
    for (const r of this.runners.values()) {
      if (r.lives <= 0) continue;
      aliveCount += 1;

      if (r.sprintTimer > 0) r.sprintTimer = Math.max(0, r.sprintTimer - dt);
      if (r.invulnTimer > 0) r.invulnTimer = Math.max(0, r.invulnTimer - dt);

      if (r.jumpY > 0 || r.vy !== 0) {
        r.jumpY += r.vy * dt;
        r.vy -= 1480 * dt;
        if (r.jumpY <= 0) {
          r.jumpY = 0;
          r.vy = 0;
          r.jumpsUsed = 0;
        }
      }

      const speedMult = r.sprintTimer > 0 ? 1.55 : 1.0;
      r.distance += dt * 16 * speedMult;
      if (this.tickCount % 10 === 0) {
        this.room.scores.addPoints(r.id, Math.round(5 * speedMult));
      }

      for (const obs of this.obstacles) {
        if (obs.lane !== r.lane) continue;
        if (Math.abs(obs.x - r.x) < 28) {
          if (obs.kind === 'star') {
            obs.x = -100;
            r.combo += 1;
            this.room.scores.addPoints(r.id, 30 + Math.min(30, r.combo * 5), { objective: true });
            this.callbacks.sendHaptic(r.id, 'score');
            this.callbacks.broadcastSfx('score');
          } else if (obs.kind === 'shield') {
            obs.x = -100;
            r.shield = true;
            this.room.scores.addPoints(r.id, 20, { objective: true });
            this.callbacks.sendHaptic(r.id, 'tap');
          } else if (obs.kind === 'ramp') {
            obs.x = -100;
            r.vy = 620;
            r.jumpsUsed = 1;
            this.room.scores.addPoints(r.id, 25, { objective: true });
            this.callbacks.sendHaptic(r.id, 'score');
          } else if (obs.kind === 'barrier' && r.jumpY < 34 && r.invulnTimer <= 0) {
            if (r.shield) {
              r.shield = false;
              r.invulnTimer = 1.0;
              obs.x = -100;
              this.callbacks.sendHaptic(r.id, 'tap');
            } else {
              r.lives -= 1;
              r.combo = 0;
              r.invulnTimer = 1.4;
              this.room.scores.addPenalty(r.id, 15);
              this.callbacks.sendHaptic(r.id, 'hit');
              this.callbacks.broadcastSfx('hit');
            }
          }
        }
      }
    }

    if (aliveCount === 0 || this.timeRemainingSec <= 0) {
      this.endGame({
        es: '¡Carrera de obstáculos completada!',
        en: 'Obstacle sprint complete!',
      });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const r of this.runners.values()) {
      prompts[r.id] = {
        layout: 'joystick_buttons',
        customData: {
          mode: 'obstacle-rush',
          buttons: ['up', 'down', 'jump', 'dash'],
          lives: r.lives,
        },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      runners: Array.from(this.runners.values()),
      obstacles: this.obstacles,
    };
  }
}
