import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { CharacterAnimState, ControllerPromptState } from '../../shared/types.js';

interface Fighter {
  id: string;
  name: string;
  color: string;
  x: number;
  y: number;
  aimX: number;
  aimY: number;
  ix: number;
  iy: number;
  hp: number;
  alive: boolean;
  dashTimer: number;
  shieldTimer: number;
  fireCooldown: number;
  tripleTimer: number;
  attackTimer: number;
  hitTimer: number;
  animState: CharacterAnimState;
  isBot?: boolean;
}

const ARENA_PILLARS = [
  { x: 320, y: 200, r: 34 },
  { x: 680, y: 200, r: 34 },
  { x: 320, y: 400, r: 34 },
  { x: 680, y: 400, r: 34 },
];

export class MiniArenaGame extends BaseGameSession {
  private fighters = new Map<string, Fighter>();
  private projectiles: Array<{ id: number; ownerId: string; x: number; y: number; vx: number; vy: number; color: string }> = [];
  private orbs: Array<{ id: number; x: number; y: number; kind: 'heal' | 'triple' | 'shield' }> = [];
  private nextId = 1;
  private roundPause = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('mini-arena', room, callbacks, 40);
    this.maxRounds = 3;
    this.timeRemainingSec = 100;
  }

  protected onStart(): void {
    this.spawnRound();
  }

  private spawnRound(): void {
    this.fighters.clear();
    this.projectiles = [];
    const spawns = [
      { x: 140, y: 120 },
      { x: 860, y: 480 },
      { x: 860, y: 120 },
      { x: 140, y: 480 },
    ];
    const list = this.room.players.getAll();
    list.forEach((p, idx) => {
      const sp = spawns[idx % spawns.length];
      this.fighters.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        x: sp.x,
        y: sp.y,
        aimX: sp.x < 500 ? 1 : -1,
        aimY: 0,
        ix: 0,
        iy: 0,
        hp: 100,
        alive: true,
        dashTimer: 0,
        shieldTimer: 0,
        fireCooldown: 0,
        tripleTimer: 0,
        attackTimer: 0,
        hitTimer: 0,
        animState: 'idle',
      });
    });
    if (list.length === 1) {
      this.fighters.set('bot_1', {
        id: 'bot_1',
        name: 'NEX-BOT',
        color: '#94a3b8',
        x: 860,
        y: 480,
        aimX: -1,
        aimY: 0,
        ix: 0,
        iy: 0,
        hp: 100,
        alive: true,
        dashTimer: 0,
        shieldTimer: 0,
        fireCooldown: 0,
        tripleTimer: 0,
        attackTimer: 0,
        hitTimer: 0,
        animState: 'idle',
        isBot: true,
      });
    }
    this.orbs = [
      { id: this.nextId++, x: 500, y: 150, kind: 'heal' },
      { id: this.nextId++, x: 500, y: 450, kind: 'triple' },
      { id: this.nextId++, x: 500, y: 300, kind: 'shield' },
    ];
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const f = this.fighters.get(playerId);
    if (!f || !f.alive) return;

    if (input.kind === 'move') {
      f.ix = input.x;
      f.iy = input.y;
      if (Math.hypot(input.x, input.y) > 0.2) {
        const len = Math.hypot(input.x, input.y);
        f.aimX = input.x / len;
        f.aimY = input.y / len;
      }
    } else if (input.kind === 'button' && input.pressed) {
      if ((input.action === 'attack' || input.action === 'action') && f.fireCooldown <= 0) {
        f.fireCooldown = 0.32;
        f.attackTimer = 0.25;
        const baseAng = Math.atan2(f.aimY, f.aimX);
        const spreads = f.tripleTimer > 0 ? [-0.24, 0, 0.24] : [0];
        for (const offset of spreads) {
          const ang = baseAng + offset;
          this.projectiles.push({
            id: this.nextId++,
            ownerId: f.id,
            x: f.x + Math.cos(ang) * 26,
            y: f.y + Math.sin(ang) * 26,
            vx: Math.cos(ang) * 540,
            vy: Math.sin(ang) * 540,
            color: f.color,
          });
        }
        this.callbacks.sendHaptic(f.id, 'tap');
        this.callbacks.broadcastSfx('laser');
      } else if (input.action === 'dash' && f.dashTimer <= 0) {
        f.dashTimer = 0.45;
        this.callbacks.sendHaptic(f.id, 'tap');
      } else if (input.action === 'shield' && f.shieldTimer <= 0) {
        f.shieldTimer = 1.6;
        this.callbacks.sendHaptic(f.id, 'tap');
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.roundPause > 0) {
      this.roundPause -= dt;
      if (this.roundPause <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Combates finalizados en Mini Arena!', en: 'Mini Arena battles complete!' });
        } else {
          this.round += 1;
          this.spawnRound();
        }
      }
      return;
    }

    for (const f of this.fighters.values()) {
      if (!f.alive) {
        f.animState = 'lose';
        continue;
      }
      if (f.dashTimer > 0) f.dashTimer = Math.max(0, f.dashTimer - dt);
      if (f.shieldTimer > 0) f.shieldTimer = Math.max(0, f.shieldTimer - dt);
      if (f.fireCooldown > 0) f.fireCooldown = Math.max(0, f.fireCooldown - dt);
      if (f.tripleTimer > 0) f.tripleTimer = Math.max(0, f.tripleTimer - dt);
      if (f.attackTimer > 0) f.attackTimer = Math.max(0, f.attackTimer - dt);
      if (f.hitTimer > 0) f.hitTimer = Math.max(0, f.hitTimer - dt);

      const moveMag = Math.hypot(f.ix, f.iy);
      if (f.hitTimer > 0) f.animState = 'hit';
      else if (f.attackTimer > 0) f.animState = 'attack';
      else if (f.dashTimer > 0.2 || moveMag > 0.55) f.animState = 'run';
      else if (moveMag > 0.12) f.animState = 'walk';
      else f.animState = 'idle';

      if (f.isBot) {
        const target = Array.from(this.fighters.values()).find((o) => !o.isBot && o.alive);
        if (target) {
          const ang = Math.atan2(target.y - f.y, target.x - f.x);
          f.aimX = Math.cos(ang);
          f.aimY = Math.sin(ang);
          f.ix = Math.cos(ang + 0.5) * 0.7;
          f.iy = Math.sin(ang + 0.5) * 0.7;
          if (f.fireCooldown <= 0) {
            f.fireCooldown = 0.95;
            this.projectiles.push({
              id: this.nextId++,
              ownerId: f.id,
              x: f.x + f.aimX * 26,
              y: f.y + f.aimY * 26,
              vx: f.aimX * 420,
              vy: f.aimY * 420,
              color: f.color,
            });
          }
        }
      }

      const speed = f.dashTimer > 0.2 ? 430 : 230;
      f.x = Math.max(55, Math.min(945, f.x + f.ix * speed * dt));
      f.y = Math.max(55, Math.min(545, f.y + f.iy * speed * dt));

      for (const pil of ARENA_PILLARS) {
        const dist = Math.hypot(f.x - pil.x, f.y - pil.y);
        if (dist < pil.r + 20) {
          const ang = Math.atan2(f.y - pil.y, f.x - pil.x);
          f.x = pil.x + Math.cos(ang) * (pil.r + 20);
          f.y = pil.y + Math.sin(ang) * (pil.r + 20);
        }
      }

      for (const orb of this.orbs) {
        if (Math.hypot(f.x - orb.x, f.y - orb.y) < 30) {
          if (orb.kind === 'heal') f.hp = Math.min(100, f.hp + 30);
          else if (orb.kind === 'triple') f.tripleTimer = 7.0;
          else if (orb.kind === 'shield') f.shieldTimer = 4.5;
          orb.x = 180 + Math.random() * 640;
          orb.y = 110 + Math.random() * 380;
          const kinds: Array<'heal' | 'triple' | 'shield'> = ['heal', 'triple', 'shield'];
          orb.kind = kinds[Math.floor(Math.random() * kinds.length)];
          if (!f.isBot) {
            this.room.scores.addPoints(f.id, 30, { objective: true });
            this.callbacks.sendHaptic(f.id, 'score');
          }
        }
      }
    }

    for (const p of this.projectiles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      for (const pil of ARENA_PILLARS) {
        if (Math.hypot(p.x - pil.x, p.y - pil.y) < pil.r) p.x = -500;
      }
      for (const f of this.fighters.values()) {
        if (!f.alive || f.id === p.ownerId) continue;
        if (Math.hypot(p.x - f.x, p.y - f.y) < 24) {
          p.x = -500;
          if (f.shieldTimer > 0.6) {
            this.callbacks.broadcastSfx('tap');
            continue;
          }
          f.hp -= 34;
          f.hitTimer = 0.35;
          if (!f.isBot) this.callbacks.sendHaptic(f.id, 'hit');
          this.callbacks.broadcastSfx('hit');
          if (!p.ownerId.startsWith('bot_')) {
            this.room.scores.addPoints(p.ownerId, 30);
          }
          if (f.hp <= 0) {
            f.hp = 0;
            f.alive = false;
            if (!p.ownerId.startsWith('bot_')) {
              this.room.scores.addPoints(p.ownerId, 80, { objective: true });
              this.callbacks.sendHaptic(p.ownerId, 'score');
            }
          }
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.x > 0 && p.x < 1000 && p.y > 0 && p.y < 600);

    const alive = Array.from(this.fighters.values()).filter((f) => f.alive);
    if (alive.length <= 1) {
      if (alive[0]) {
        alive[0].animState = 'win';
        if (!alive[0].isBot) {
          this.room.scores.addRoundWin(alive[0].id, 100);
          this.callbacks.sendHaptic(alive[0].id, 'victory');
        }
      }
      this.roundPause = 1.8;
    } else if (this.timeRemainingSec <= 0) {
      this.endGame({ es: '¡Tiempo acabado en Mini Arena!', en: 'Time up in Mini Arena!' });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const f of this.fighters.values()) {
      if (f.isBot) continue;
      prompts[f.id] = {
        layout: 'joystick_buttons',
        customData: { mode: 'mini-arena', buttons: ['attack', 'dash', 'shield'], hp: f.hp, alive: f.alive },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      fighters: Array.from(this.fighters.values()),
      projectiles: this.projectiles,
      pillars: ARENA_PILLARS,
      orbs: this.orbs,
    };
  }
}

interface HexTile {
  id: number;
  x: number;
  y: number;
  state: 'safe' | 'warning' | 'gone';
  timer: number;
}

export class LastPlatformGame extends BaseGameSession {
  private tiles: HexTile[] = [];
  private players = new Map<string, { id: string; name: string; color: string; x: number; y: number; vx: number; vy: number; ix: number; iy: number; alive: boolean; jumpZ: number; vz: number; bumpCd: number }>();
  private roundPause = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('last-platform', room, callbacks, 40);
    this.maxRounds = 3;
    this.timeRemainingSec = 90;
  }

  protected onStart(): void {
    this.initRound();
  }

  private initRound(): void {
    this.tiles = [];
    let id = 1;
    for (let row = 0; row < 5; row += 1) {
      for (let col = 0; col < 7; col += 1) {
        const offsetX = row % 2 === 1 ? 45 : 0;
        this.tiles.push({
          id: id++,
          x: 215 + col * 90 + offsetX,
          y: 140 + row * 80,
          state: 'safe',
          timer: 0,
        });
      }
    }
    const list = this.room.players.getAll();
    list.forEach((p, idx) => {
      const tile = this.tiles[8 + idx * 4] ?? this.tiles[17];
      this.players.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        x: tile.x,
        y: tile.y,
        vx: 0,
        vy: 0,
        ix: 0,
        iy: 0,
        alive: true,
        jumpZ: 0,
        vz: 0,
        bumpCd: 0,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const p = this.players.get(playerId);
    if (!p || !p.alive) return;
    if (input.kind === 'move') {
      p.ix = input.x;
      p.iy = input.y;
    } else if (input.kind === 'button' && input.pressed) {
      if (input.action === 'jump' && p.jumpZ === 0) {
        p.vz = 380;
        this.callbacks.sendHaptic(p.id, 'tap');
        this.callbacks.broadcastSfx('jump');
      } else if ((input.action === 'attack' || input.action === 'bump' || input.action === 'action') && p.bumpCd <= 0) {
        p.bumpCd = 1.0;
        for (const other of this.players.values()) {
          if (other.id !== p.id && other.alive && Math.hypot(other.x - p.x, other.y - p.y) < 68) {
            const ang = Math.atan2(other.y - p.y, other.x - p.x);
            other.vx += Math.cos(ang) * 420;
            other.vy += Math.sin(ang) * 420;
            this.room.scores.addPoints(p.id, 35, { objective: true });
            this.callbacks.sendHaptic(other.id, 'hit');
            this.callbacks.broadcastSfx('hit');
          }
        }
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.roundPause > 0) {
      this.roundPause -= dt;
      if (this.roundPause <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Desafío de plataformas completado!', en: 'Last Platform challenge finished!' });
        } else {
          this.round += 1;
          this.initRound();
        }
      }
      return;
    }

    // Periodically crumble random tiles
    if (this.tickCount % 22 === 0) {
      const safeTiles = this.tiles.filter((t) => t.state === 'safe');
      if (safeTiles.length > 4) {
        const pick = safeTiles[Math.floor(Math.random() * safeTiles.length)];
        pick.state = 'warning';
        pick.timer = 1.5;
      }
    }

    for (const t of this.tiles) {
      if (t.state === 'warning') {
        t.timer -= dt;
        if (t.timer <= 0) {
          t.state = 'gone';
        }
      }
    }

    for (const p of this.players.values()) {
      if (!p.alive) continue;
      if (p.bumpCd > 0) p.bumpCd = Math.max(0, p.bumpCd - dt);
      p.x += (p.ix * 215 + p.vx) * dt;
      p.y += (p.iy * 215 + p.vy) * dt;
      p.vx *= Math.pow(0.08, dt);
      p.vy *= Math.pow(0.08, dt);

      if (p.jumpZ > 0 || p.vz > 0) {
        p.jumpZ += p.vz * dt;
        p.vz -= 1050 * dt;
        if (p.jumpZ <= 0) {
          p.jumpZ = 0;
          p.vz = 0;
        }
      }

      if (p.jumpZ === 0) {
        const stoodOn = this.tiles.find((t) => t.state !== 'gone' && Math.hypot(t.x - p.x, t.y - p.y) < 42);
        if (!stoodOn) {
          p.alive = false;
          this.callbacks.sendHaptic(p.id, 'error');
          this.callbacks.broadcastSfx('hit');
        } else {
          if (stoodOn.state === 'safe' && this.tickCount % 15 === 0) {
            this.room.scores.addPoints(p.id, 5);
          }
          if (stoodOn.state === 'safe') {
            stoodOn.state = 'warning';
            stoodOn.timer = 1.9;
          }
        }
      }
    }

    const alive = Array.from(this.players.values()).filter((p) => p.alive);
    const total = this.players.size;
    if ((total > 1 && alive.length <= 1) || (total === 1 && alive.length === 0)) {
      if (alive[0]) {
        this.room.scores.addRoundWin(alive[0].id, 150);
      }
      this.roundPause = 1.6;
    } else if (this.timeRemainingSec <= 0) {
      this.endGame({ es: '¡Final de Last Platform!', en: 'Last Platform finished!' });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const p of this.players.values()) {
      prompts[p.id] = {
        layout: 'joystick_buttons',
        customData: { mode: 'last-platform', buttons: ['jump', 'bump'], alive: p.alive },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      tiles: this.tiles,
      players: Array.from(this.players.values()),
    };
  }
}

export class SpaceClashGame extends BaseGameSession {
  private ships = new Map<string, { id: string; name: string; color: string; x: number; y: number; vx: number; vy: number; angle: number; ix: number; iy: number; thrust: boolean; fireCd: number }>();
  private lasers: Array<{ id: number; ownerId: string; x: number; y: number; vx: number; vy: number; color: string }> = [];
  private asteroids: Array<{ id: number; x: number; y: number; vx: number; vy: number; r: number; gold: boolean }> = [];
  private nextId = 1;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('space-clash', room, callbacks, 40);
    this.timeRemainingSec = 75;
  }

  protected onStart(): void {
    this.room.players.getAll().forEach((p, idx) => {
      this.ships.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        x: 200 + idx * 180,
        y: 160 + (idx % 2) * 260,
        vx: 0,
        vy: 0,
        angle: 0,
        ix: 0,
        iy: 0,
        thrust: false,
        fireCd: 0,
      });
    });
    for (let i = 0; i < 8; i += 1) {
      this.spawnAsteroid(i < 2);
    }
  }

  private spawnAsteroid(gold: boolean): void {
    this.asteroids.push({
      id: this.nextId++,
      x: 100 + Math.random() * 800,
      y: 80 + Math.random() * 440,
      vx: (Math.random() - 0.5) * 90,
      vy: (Math.random() - 0.5) * 90,
      r: gold ? 22 : 28,
      gold,
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const s = this.ships.get(playerId);
    if (!s) return;
    if (input.kind === 'move') {
      s.ix = input.x;
      s.iy = input.y;
      if (Math.hypot(input.x, input.y) > 0.2) {
        s.angle = Math.atan2(input.y, input.x);
      }
    } else if (input.kind === 'button') {
      if (input.action === 'dash' || input.action === 'thrust') s.thrust = input.pressed;
      if ((input.action === 'attack' || input.action === 'action') && input.pressed && s.fireCd <= 0) {
        s.fireCd = 0.28;
        this.lasers.push({
          id: this.nextId++,
          ownerId: s.id,
          x: s.x + Math.cos(s.angle) * 24,
          y: s.y + Math.sin(s.angle) * 24,
          vx: Math.cos(s.angle) * 580,
          vy: Math.sin(s.angle) * 580,
          color: s.color,
        });
        this.callbacks.sendHaptic(s.id, 'tap');
        this.callbacks.broadcastSfx('laser');
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    while (this.asteroids.length < 7) {
      this.spawnAsteroid(Math.random() < 0.3);
    }

    for (const s of this.ships.values()) {
      if (s.fireCd > 0) s.fireCd = Math.max(0, s.fireCd - dt);
      const accel = s.thrust ? 480 : 300;
      s.vx = s.vx * Math.pow(0.25, dt) + s.ix * accel * dt;
      s.vy = s.vy * Math.pow(0.25, dt) + s.iy * accel * dt;
      s.x = (s.x + s.vx * dt + 1000) % 1000;
      s.y = (s.y + s.vy * dt + 600) % 600;
    }

    for (const a of this.asteroids) {
      a.x = (a.x + a.vx * dt + 1000) % 1000;
      a.y = (a.y + a.vy * dt + 600) % 600;
    }

    for (const l of this.lasers) {
      l.x += l.vx * dt;
      l.y += l.vy * dt;

      for (const a of this.asteroids) {
        if (Math.hypot(l.x - a.x, l.y - a.y) < a.r + 6) {
          l.x = -999;
          a.x = -999;
          this.room.scores.addPoints(l.ownerId, a.gold ? 50 : 20, { objective: true });
          this.callbacks.sendHaptic(l.ownerId, 'score');
          this.callbacks.broadcastSfx('score');
        }
      }
      for (const s of this.ships.values()) {
        if (s.id !== l.ownerId && Math.hypot(l.x - s.x, l.y - s.y) < 22) {
          l.x = -999;
          this.room.scores.addPoints(l.ownerId, 60, { objective: true });
          this.callbacks.sendHaptic(s.id, 'hit');
          this.callbacks.sendHaptic(l.ownerId, 'score');
          this.callbacks.broadcastSfx('hit');
        }
      }
    }

    this.asteroids = this.asteroids.filter((a) => a.x >= 0);
    this.lasers = this.lasers.filter((l) => l.x > 0 && l.x < 1000 && l.y > 0 && l.y < 600);

    if (this.timeRemainingSec <= 0) {
      this.endGame({ es: '¡Sector espacial conquistado!', en: 'Space sector cleared!' });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const s of this.ships.values()) {
      prompts[s.id] = {
        layout: 'joystick_buttons',
        customData: { mode: 'space-clash', buttons: ['attack', 'dash'] },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      ships: Array.from(this.ships.values()),
      lasers: this.lasers,
      asteroids: this.asteroids,
    };
  }
}

export class DodgeMastersGame extends BaseGameSession {
  private players = new Map<string, { id: string; name: string; color: string; x: number; y: number; ix: number; iy: number; lives: number; dashTimer: number; invuln: number }>();
  private hazards: Array<{ id: number; x: number; y: number; vx: number; vy: number; r: number }> = [];
  private stars: Array<{ id: number; x: number; y: number }> = [];
  private nextId = 1;
  private spawnCd = 0.6;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('dodge-masters', room, callbacks, 40);
    this.timeRemainingSec = 60;
  }

  protected onStart(): void {
    this.room.players.getAll().forEach((p, idx) => {
      this.players.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        x: 380 + idx * 80,
        y: 300,
        ix: 0,
        iy: 0,
        lives: 3,
        dashTimer: 0,
        invuln: 0,
      });
    });
    this.stars = [
      { id: this.nextId++, x: 250, y: 200 },
      { id: this.nextId++, x: 750, y: 400 },
    ];
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const p = this.players.get(playerId);
    if (!p || p.lives <= 0) return;
    if (input.kind === 'move') {
      p.ix = input.x;
      p.iy = input.y;
    } else if (input.kind === 'button' && input.pressed && input.action === 'dash' && p.dashTimer <= 0) {
      p.dashTimer = 0.5;
      p.invuln = Math.max(p.invuln, 0.25);
      this.callbacks.sendHaptic(p.id, 'tap');
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    this.spawnCd -= dt;
    if (this.spawnCd <= 0) {
      this.spawnCd = Math.max(0.28, 0.72 - (60 - this.timeRemainingSec) * 0.007);
      const fromLeft = Math.random() < 0.5;
      const horizontal = Math.random() < 0.5;
      if (horizontal) {
        this.hazards.push({
          id: this.nextId++,
          x: fromLeft ? 0 : 1000,
          y: 60 + Math.random() * 480,
          vx: (fromLeft ? 1 : -1) * (220 + Math.random() * 140),
          vy: (Math.random() - 0.5) * 90,
          r: 14,
        });
      } else {
        this.hazards.push({
          id: this.nextId++,
          x: 60 + Math.random() * 880,
          y: fromLeft ? 0 : 600,
          vx: (Math.random() - 0.5) * 90,
          vy: (fromLeft ? 1 : -1) * (220 + Math.random() * 140),
          r: 14,
        });
      }
    }

    for (const h of this.hazards) {
      h.x += h.vx * dt;
      h.y += h.vy * dt;
    }
    this.hazards = this.hazards.filter((h) => h.x > -40 && h.x < 1040 && h.y > -40 && h.y < 640);

    let aliveCount = 0;
    for (const p of this.players.values()) {
      if (p.lives <= 0) continue;
      aliveCount += 1;
      if (p.dashTimer > 0) p.dashTimer = Math.max(0, p.dashTimer - dt);
      if (p.invuln > 0) p.invuln = Math.max(0, p.invuln - dt);

      const speed = p.dashTimer > 0.25 ? 430 : 255;
      p.x = Math.max(40, Math.min(960, p.x + p.ix * speed * dt));
      p.y = Math.max(40, Math.min(560, p.y + p.iy * speed * dt));

      if (this.tickCount % 15 === 0) {
        this.room.scores.addPoints(p.id, 6);
      }

      for (const s of this.stars) {
        if (Math.hypot(p.x - s.x, p.y - s.y) < 30) {
          this.room.scores.addPoints(p.id, 40, { objective: true });
          s.x = 120 + Math.random() * 760;
          s.y = 100 + Math.random() * 400;
          this.callbacks.sendHaptic(p.id, 'score');
          this.callbacks.broadcastSfx('score');
        }
      }

      if (p.invuln <= 0) {
        for (const h of this.hazards) {
          if (Math.hypot(p.x - h.x, p.y - h.y) < h.r + 16) {
            p.lives -= 1;
            p.invuln = 1.3;
            h.x = -500;
            this.room.scores.addPenalty(p.id, 20);
            this.callbacks.sendHaptic(p.id, 'hit');
            this.callbacks.broadcastSfx('hit');
            break;
          }
        }
      }
    }

    if (aliveCount === 0 || this.timeRemainingSec <= 0) {
      for (const p of this.players.values()) {
        if (p.lives > 0) this.room.scores.addRoundWin(p.id, 80);
      }
      this.endGame({ es: '¡Prueba de reflejos completada!', en: 'Dodge Masters complete!' });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const p of this.players.values()) {
      prompts[p.id] = {
        layout: 'joystick_buttons',
        customData: { mode: 'dodge-masters', buttons: ['dash'], lives: p.lives },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      players: Array.from(this.players.values()),
      hazards: this.hazards,
      stars: this.stars,
    };
  }
}
