import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState, LocalizedText } from '../../shared/types.js';

interface TowerBlock {
  x: number;
  width: number;
}

interface TowerState {
  id: string;
  name: string;
  color: string;
  blocks: TowerBlock[];
  movingX: number;
  movingDir: number;
  movingWidth: number;
  active: boolean;
}

export class TowerBuildersGame extends BaseGameSession {
  private towers = new Map<string, TowerState>();

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('tower-builders', room, callbacks, 40);
    this.timeRemainingSec = 55;
  }

  protected onStart(): void {
    this.room.players.getAll().forEach((p) => {
      this.towers.set(p.id, {
        id: p.id,
        name: p.name,
        color: p.colorHex,
        blocks: [{ x: 0.5, width: 0.48 }],
        movingX: 0.25,
        movingDir: 1,
        movingWidth: 0.48,
        active: true,
      });
    });
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const t = this.towers.get(playerId);
    if (!t || !t.active) return;
    const isDrop =
      (input.kind === 'button' && input.pressed && (input.action === 'drop' || input.action === 'action')) ||
      (input.kind === 'gesture' && input.direction === 'tap');
    if (!isDrop) return;

    const top = t.blocks[t.blocks.length - 1];
    const topLeft = top.x - top.width / 2;
    const topRight = top.x + top.width / 2;
    const curLeft = t.movingX - t.movingWidth / 2;
    const curRight = t.movingX + t.movingWidth / 2;

    const overlapLeft = Math.max(topLeft, curLeft);
    const overlapRight = Math.min(topRight, curRight);
    const overlapWidth = overlapRight - overlapLeft;

    if (overlapWidth <= 0.04) {
      t.active = false;
      this.callbacks.sendHaptic(t.id, 'error');
      this.callbacks.broadcastSfx('hit');
      return;
    }

    const perfect = Math.abs(t.movingX - top.x) < 0.03;
    const newWidth = perfect ? top.width : overlapWidth;
    const newX = perfect ? top.x : (overlapLeft + overlapRight) / 2;
    t.blocks.push({ x: newX, width: newWidth });
    t.movingWidth = newWidth;
    t.movingX = 0.2;
    t.movingDir = 1;

    const pts = perfect ? 55 : Math.max(20, Math.round(overlapWidth * 90));
    this.room.scores.recordAttempt(t.id, true, pts);
    this.callbacks.sendHaptic(t.id, 'score');
    this.callbacks.broadcastSfx('score');
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    let activeCount = 0;
    for (const t of this.towers.values()) {
      if (!t.active) continue;
      activeCount += 1;
      const speed = 0.55 + Math.min(0.9, t.blocks.length * 0.055);
      t.movingX += t.movingDir * speed * dt;
      if (t.movingX > 0.82) {
        t.movingX = 0.82;
        t.movingDir = -1;
      } else if (t.movingX < 0.18) {
        t.movingX = 0.18;
        t.movingDir = 1;
      }
    }

    if (activeCount === 0 || this.timeRemainingSec <= 0) {
      this.endGame({ es: '¡Torres construidas!', en: 'Tower Builders complete!' });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const t of this.towers.values()) {
      prompts[t.id] = {
        layout: 'precision_tap',
        locked: !t.active,
        customData: { height: t.blocks.length },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      towers: Array.from(this.towers.values()),
    };
  }
}

interface MysteryLock {
  id: number;
  title: LocalizedText;
  code: string;
  clues: LocalizedText[];
  solved: boolean;
}

export class MysteryRoomGame extends BaseGameSession {
  private locks: MysteryLock[] = [
    {
      id: 1,
      title: { es: 'Candado I: Secuencia Lunar', en: 'Lock I: Lunar Sequence' },
      code: '427',
      clues: [
        { es: 'Primer dígito: lados de un cuadrado (4).', en: 'First digit: sides of a square (4).' },
        { es: 'Segundo dígito: el único primo par (2).', en: 'Second digit: only even prime (2).' },
        { es: 'Tercer dígito: días de la semana (7).', en: 'Third digit: days in a week (7).' },
      ],
      solved: false,
    },
    {
      id: 2,
      title: { es: 'Candado II: Código Binario', en: 'Lock II: Binary Vault' },
      code: '101',
      clues: [
        { es: 'Empieza y termina con UNO.', en: 'Starts and ends with ONE.' },
        { es: 'En el centro hay CERO (5 en binario).', en: 'Center digit is ZERO (binary 5).' },
        { es: 'Solo tiene dígitos 0 y 1.', en: 'Uses only digits 0 and 1.' },
      ],
      solved: false,
    },
    {
      id: 3,
      title: { es: 'Candado III: Prisma NEXORA', en: 'Lock III: NEXORA Prism' },
      code: '369',
      clues: [
        { es: 'Primer dígito: vértices de un triángulo (3).', en: 'First digit: corners of a triangle (3).' },
        { es: 'Cada dígito suma +3 al anterior.', en: 'Each digit adds +3 to the previous.' },
        { es: 'Último dígito: el mayor impar de un dígito (9).', en: 'Last digit: largest single odd digit (9).' },
      ],
      solved: false,
    },
  ];
  private currentLockIdx = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('mystery-room', room, callbacks, 100);
    this.maxRounds = this.locks.length;
    this.timeRemainingSec = 110;
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    const lock = this.locks[this.currentLockIdx];
    if (!lock || lock.solved) return;
    let codeGuess = '';
    if (input.kind === 'text') codeGuess = input.text.trim();
    if (input.kind === 'puzzle_action' && typeof input.payload?.code === 'string') {
      codeGuess = input.payload.code.trim();
    }
    if (!codeGuess) return;

    if (codeGuess === lock.code) {
      lock.solved = true;
      this.room.scores.recordAttempt(playerId, true, 120);
      for (const pid of this.getPlayerIds()) {
        if (pid !== playerId) this.room.scores.addPoints(pid, 60, { objective: true });
        this.callbacks.sendHaptic(pid, 'score');
      }
      this.callbacks.broadcastSfx('score');
      this.currentLockIdx += 1;
      this.round = Math.min(this.maxRounds, this.currentLockIdx + 1);
      if (this.currentLockIdx >= this.locks.length) {
        this.endGame(
          { es: '¡Escaparon de Mystery Room a tiempo!', en: 'Escaped Mystery Room in time!' },
          { isCoopVictory: true }
        );
      }
    } else {
      this.room.scores.recordAttempt(playerId, false, -10);
      this.callbacks.sendHaptic(playerId, 'error');
      this.callbacks.broadcastSfx('hit');
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.timeRemainingSec <= 0) {
      this.endGame(
        { es: 'El tiempo expiró antes de abrir todos los candados.', en: 'Time expired before unlocking the vault.' },
        { isCoopVictory: false }
      );
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const lock = this.locks[this.currentLockIdx] ?? this.locks[this.locks.length - 1];
    const prompts: Record<string, ControllerPromptState> = {};
    const ids = this.getPlayerIds();
    ids.forEach((pid, idx) => {
      const clue = lock.clues[idx % lock.clues.length];
      prompts[pid] = {
        layout: 'mystery_console',
        roundKey: `${lock.id}`,
        promptText: clue,
        customData: { lockTitle: lock.title, codeLength: lock.code.length },
      };
    });
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      locks: this.locks.map((l) => ({ id: l.id, title: l.title, solved: l.solved })),
      currentLockIdx: this.currentLockIdx,
      currentLock: this.locks[this.currentLockIdx] ?? null,
    };
  }
}

export class MemoryBattleGame extends BaseGameSession {
  private sequence: number[] = [];
  private showPhase = true;
  private showIdx = 0;
  private showTimer = 0.6;
  private progress = new Map<string, number>();
  private completed = new Set<string>();
  private failed = new Set<string>();

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('memory-battle', room, callbacks, 80);
    this.maxRounds = 6;
    this.timeRemainingSec = 15;
    this.setupRound(3);
  }

  private setupRound(len: number): void {
    this.sequence = Array.from({ length: len }, () => Math.floor(Math.random() * 4));
    this.showPhase = true;
    this.showIdx = 0;
    this.showTimer = 0.55;
    this.progress.clear();
    this.completed.clear();
    this.failed.clear();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showPhase || this.completed.has(playerId) || this.failed.has(playerId)) return;
    if (input.kind !== 'answer') return;
    const pad = Number(input.optionId);
    if (!Number.isInteger(pad) || pad < 0 || pad > 3) return;
    const step = this.progress.get(playerId) ?? 0;

    if (pad === this.sequence[step]) {
      this.progress.set(playerId, step + 1);
      this.callbacks.sendHaptic(playerId, 'tap');
      this.callbacks.broadcastSfx(`note_${pad}`);
      if (step + 1 >= this.sequence.length) {
        this.completed.add(playerId);
        this.room.scores.recordAttempt(playerId, true, 70 + this.round * 20);
        this.callbacks.sendHaptic(playerId, 'score');
      }
    } else {
      this.failed.add(playerId);
      this.room.scores.recordAttempt(playerId, false, -15);
      this.callbacks.sendHaptic(playerId, 'error');
    }
  }

  protected onTick(dt: number): void {
    if (this.showPhase) {
      this.showTimer -= dt;
      if (this.showTimer <= 0) {
        if (this.showIdx < this.sequence.length) {
          this.callbacks.broadcastSfx(`note_${this.sequence[this.showIdx]}`);
          this.showIdx += 1;
          this.showTimer = 0.58;
        } else {
          this.showPhase = false;
          this.timeRemainingSec = 10 + this.round * 2;
        }
      }
      return;
    }

    this.timeRemainingSec -= dt;
    const allFinished = this.getPlayerIds().every(
      (id) => this.completed.has(id) || this.failed.has(id)
    );
    if (allFinished || this.timeRemainingSec <= 0) {
      if (this.round >= this.maxRounds) {
        this.endGame({ es: '¡Memory Battle finalizado!', en: 'Memory Battle complete!' });
        return;
      }
      this.round += 1;
      this.setupRound(2 + this.round);
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'memory_grid',
        locked: this.showPhase || this.completed.has(pid) || this.failed.has(pid),
        roundKey: `${this.round}`,
        promptText: this.showPhase
          ? { es: 'Memoriza la secuencia...', en: 'Memorize the sequence...' }
          : { es: 'Repite los colores en orden', en: 'Repeat the colors in order' },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      showPhase: this.showPhase,
      litPad: this.showPhase && this.showIdx > 0 ? this.sequence[this.showIdx - 1] : null,
      sequenceLen: this.sequence.length,
      completedIds: Array.from(this.completed),
      failedIds: Array.from(this.failed),
    };
  }
}

interface BombModule {
  id: string;
  kind: 'wires' | 'keypad' | 'switch' | 'freq';
  title: LocalizedText;
  target: string;
  clue: LocalizedText;
  defused: boolean;
}

export class BombSquadGame extends BaseGameSession {
  private modules: BombModule[] = [
    {
      id: 'wires',
      kind: 'wires',
      title: { es: 'Módulo Cables', en: 'Wire Module' },
      target: 'cyan',
      clue: { es: 'Corta el cable CIAN si el código termina en par.', en: 'Cut the CYAN wire.' },
      defused: false,
    },
    {
      id: 'keypad',
      kind: 'keypad',
      title: { es: 'Teclado PIN', en: 'PIN Keypad' },
      target: '842',
      clue: { es: 'Ingresa el PIN de seguridad: 842.', en: 'Enter safety PIN: 842.' },
      defused: false,
    },
    {
      id: 'switch',
      kind: 'switch',
      title: { es: 'Interruptor Principal', en: 'Master Switch' },
      target: 'gamma',
      clue: { es: 'Activa el canal GAMMA.', en: 'Flip channel GAMMA.' },
      defused: false,
    },
    {
      id: 'freq',
      kind: 'freq',
      title: { es: 'Frecuencia Pulso', en: 'Pulse Frequency' },
      target: '60Hz',
      clue: { es: 'Sintoniza exactamente 60Hz.', en: 'Tune frequency to 60Hz.' },
      defused: false,
    },
  ];
  private strikes = 0;
  private maxStrikes = 3;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('bomb-squad', room, callbacks, 100);
    this.timeRemainingSec = 90;
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (input.kind !== 'puzzle_action') return;
    const modId = String(input.payload?.moduleId ?? '');
    const value = String(input.payload?.value ?? '');
    const mod = this.modules.find((m) => m.id === modId);
    if (!mod || mod.defused) return;

    if (value === mod.target) {
      mod.defused = true;
      this.room.scores.recordAttempt(playerId, true, 100);
      for (const pid of this.getPlayerIds()) {
        if (pid !== playerId) this.room.scores.addPoints(pid, 40, { objective: true });
        this.callbacks.sendHaptic(pid, 'score');
      }
      this.callbacks.broadcastSfx('score');

      if (this.modules.every((m) => m.defused)) {
        this.endGame(
          { es: '¡Artefacto desactivado! Misión cumplida.', en: 'Device defused! Mission accomplished.' },
          { isCoopVictory: true }
        );
      }
    } else {
      this.strikes += 1;
      this.room.scores.recordAttempt(playerId, false, -25);
      this.callbacks.sendHaptic(playerId, 'error');
      this.callbacks.broadcastSfx('hit');
      if (this.strikes >= this.maxStrikes) {
        this.endGame(
          { es: 'Demasiados errores en Bomb Squad.', en: 'Too many strikes in Bomb Squad.' },
          { isCoopVictory: false }
        );
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.timeRemainingSec <= 0) {
      this.endGame(
        { es: 'El temporizador llegó a 0:00.', en: 'Timer reached 0:00.' },
        { isCoopVictory: false }
      );
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    const ids = this.getPlayerIds();
    const activeMods = this.modules.filter((m) => !m.defused);
    ids.forEach((pid, idx) => {
      const manualMod = activeMods[idx % Math.max(1, activeMods.length)] ?? this.modules[0];
      prompts[pid] = {
        layout: 'bomb_defusal',
        promptText: manualMod.clue,
        customData: {
          modules: this.modules.map((m) => ({ id: m.id, title: m.title, defused: m.defused })),
          strikes: this.strikes,
        },
      };
    });
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      modules: this.modules.map((m) => ({ id: m.id, kind: m.kind, title: m.title, defused: m.defused })),
      strikes: this.strikes,
      maxStrikes: this.maxStrikes,
    };
  }
}

interface ConduitTile {
  row: number;
  col: number;
  shape: 'straight' | 'corner';
  rot: number; // 0..3 (x90 deg)
  targetRot: number;
  ownerId: string;
}

// Pre-verified solvable 4x4 energy conduit path from (0,0) -> (3,3)
const PATH_SPECS: Array<{ r: number; c: number; shape: 'straight' | 'corner'; targetRot: number }> = [
  { r: 0, c: 0, shape: 'straight', targetRot: 0 }, // horizontal
  { r: 0, c: 1, shape: 'corner', targetRot: 2 },   // left + down
  { r: 1, c: 1, shape: 'straight', targetRot: 1 }, // vertical
  { r: 2, c: 1, shape: 'corner', targetRot: 0 },   // up + right
  { r: 2, c: 2, shape: 'straight', targetRot: 0 }, // horizontal
  { r: 2, c: 3, shape: 'corner', targetRot: 2 },   // left + down
  { r: 3, c: 3, shape: 'straight', targetRot: 1 }, // vertical exit
];

export class TeamPuzzleGame extends BaseGameSession {
  private tiles: ConduitTile[] = [];
  private boardsCleared = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('team-puzzle', room, callbacks, 100);
    this.maxRounds = 3;
    this.timeRemainingSec = 90;
  }

  protected onStart(): void {
    this.buildBoard();
  }

  private buildBoard(): void {
    const ids = this.getPlayerIds();
    this.tiles = [];
    for (let r = 0; r < 4; r += 1) {
      for (let c = 0; c < 4; c += 1) {
        const spec = PATH_SPECS.find((p) => p.r === r && p.c === c);
        const shape = spec ? spec.shape : (r + c) % 2 === 0 ? 'straight' : 'corner';
        const targetRot = spec ? spec.targetRot : 0;
        const offset = spec ? 1 + Math.floor(Math.random() * 2) : Math.floor(Math.random() * 4);
        this.tiles.push({
          row: r,
          col: c,
          shape,
          rot: (targetRot + offset) % 4,
          targetRot,
          ownerId: ids[(r * 4 + c) % Math.max(1, ids.length)] ?? '',
        });
      }
    }
  }

  private isBoardSolved(): boolean {
    for (const spec of PATH_SPECS) {
      const tile = this.tiles.find((t) => t.row === spec.r && t.col === spec.c);
      if (!tile) return false;
      if (tile.shape === 'straight') {
        if (tile.rot % 2 !== spec.targetRot % 2) return false;
      } else if (tile.rot !== spec.targetRot) {
        return false;
      }
    }
    return true;
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (input.kind !== 'puzzle_action') return;
    const row = Number(input.payload?.row);
    const col = Number(input.payload?.col);
    const tile = this.tiles.find((t) => t.row === row && t.col === col);
    if (!tile) return;

    tile.rot = (tile.rot + 1) % 4;
    this.callbacks.sendHaptic(playerId, 'tap');
    this.callbacks.broadcastSfx('tap');

    if (this.isBoardSolved()) {
      this.boardsCleared += 1;
      for (const pid of this.getPlayerIds()) {
        this.room.scores.addPoints(pid, 100, { objective: true });
        this.callbacks.sendHaptic(pid, 'score');
      }
      this.callbacks.broadcastSfx('score');
      if (this.boardsCleared >= this.maxRounds) {
        this.endGame(
          { es: '¡Todos los circuitos cooperativos conectados!', en: 'All cooperative circuits connected!' },
          { isCoopVictory: true }
        );
      } else {
        this.round += 1;
        this.buildBoard();
      }
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.timeRemainingSec <= 0) {
      this.endGame(
        {
          es: `Tableros completados: ${this.boardsCleared}/${this.maxRounds}`,
          en: `Boards cleared: ${this.boardsCleared}/${this.maxRounds}`,
        },
        { isCoopVictory: this.boardsCleared > 0 }
      );
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'puzzle_coop',
        roundKey: `${this.round}`,
        customData: {
          tiles: this.tiles.map((t) => ({ row: t.row, col: t.col, shape: t.shape, rot: t.rot, mine: t.ownerId === pid })),
        },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      tiles: this.tiles,
      pathCoords: PATH_SPECS.map((p) => `${p.r},${p.c}`),
      boardsCleared: this.boardsCleared,
    };
  }
}
