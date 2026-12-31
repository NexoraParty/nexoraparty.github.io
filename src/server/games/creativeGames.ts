import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState, LocalizedText } from '../../shared/types.js';

interface DrawStroke {
  points: Array<{ x: number; y: number }>;
  color: string;
  size: number;
}

const DRAW_WORDS = [
  'COHETE',
  'CASTILLO',
  'GUITARRA',
  'ROBOT',
  'MONTAÑA',
  'CORONA',
  'PULPO',
  'RELOJ',
  'FAROL',
  'DRAGÓN',
];

function normWord(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

export class DrawAndGuessGame extends BaseGameSession {
  private words = [...DRAW_WORDS].sort(() => Math.random() - 0.5);
  private strokes: DrawStroke[] = [];
  private drawerIdx = 0;
  private guessedIds = new Set<string>();
  private roundStartedAt = 0;
  private revealTimer = 0;
  private showingReveal = false;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('draw-and-guess', room, callbacks, 100);
    const playerCount = Math.max(1, room.players.count);
    this.maxRounds = Math.min(4, Math.max(3, playerCount));
    this.timeRemainingSec = 35;
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  private getDrawerId(): string {
    const ids = this.getPlayerIds();
    return ids[this.drawerIdx % Math.max(1, ids.length)] ?? '';
  }

  private getCurrentWord(): string {
    return this.words[(this.round - 1) % this.words.length];
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal) return;
    const drawerId = this.getDrawerId();

    if (playerId === drawerId && input.kind === 'draw_stroke') {
      if (input.isClear) {
        this.strokes = [];
      } else if (input.isUndo) {
        this.strokes.pop();
      } else if (input.points.length > 0) {
        this.strokes.push({
          points: input.points,
          color: input.color,
          size: input.size,
        });
        if (this.strokes.length > 240) this.strokes.shift();
        if (this.getPlayerIds().length === 1 && this.strokes.length === 4) {
          this.room.scores.addPoints(playerId, 75, { objective: true });
          this.callbacks.sendHaptic(playerId, 'score');
        }
      }
      return;
    }

    if (playerId !== drawerId && input.kind === 'text' && !this.guessedIds.has(playerId)) {
      const guess = normWord(input.text);
      const target = normWord(this.getCurrentWord());
      const responseMs = Date.now() - this.roundStartedAt;
      if (guess === target) {
        this.guessedIds.add(playerId);
        const pts = Math.max(70, Math.round(160 - responseMs / 350));
        this.room.scores.recordAttempt(playerId, true, pts, responseMs);
        this.room.scores.addPoints(drawerId, 45, { objective: true });
        this.callbacks.sendHaptic(playerId, 'score');
        this.callbacks.sendHaptic(drawerId, 'score');
        this.callbacks.broadcastSfx('score');
      } else {
        this.room.scores.recordAttempt(playerId, false, 0, responseMs);
        this.callbacks.sendHaptic(playerId, 'error');
      }
    }
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Draw & Guess completado!', en: 'Draw & Guess complete!' });
          return;
        }
        this.round += 1;
        this.drawerIdx += 1;
        this.strokes = [];
        this.guessedIds.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 35;
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    const ids = this.getPlayerIds();
    const drawerId = this.getDrawerId();
    const guessers = ids.filter((id) => id !== drawerId);
    const allGuessed = guessers.length > 0 && guessers.every((id) => this.guessedIds.has(id));
    if (allGuessed || this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 2.6;
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const drawerId = this.getDrawerId();
    const word = this.getCurrentWord();
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      if (pid === drawerId) {
        prompts[pid] = {
          layout: 'drawing_board',
          role: 'drawer',
          secretWord: word,
          roundKey: `${this.round}`,
          promptText: { es: `Dibuja: ${word}`, en: `Draw: ${word}` },
        };
      } else {
        prompts[pid] = {
          layout: 'word_guess',
          role: 'guesser',
          locked: this.showingReveal || this.guessedIds.has(pid),
          roundKey: `${this.round}`,
          promptText: this.guessedIds.has(pid)
            ? { es: '¡Acertaste!', en: 'You guessed it!' }
            : { es: 'Adivina lo que dibuja tu amigo', en: 'Guess what your friend is drawing' },
        };
      }
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const drawer = this.room.players.getById(this.getDrawerId());
    const word = this.getCurrentWord();
    return {
      drawerId: this.getDrawerId(),
      drawerName: drawer?.name ?? '',
      strokes: this.strokes,
      wordLength: word.length,
      showingReveal: this.showingReveal,
      revealedWord: this.showingReveal ? word : null,
      guessedIds: Array.from(this.guessedIds),
    };
  }
}

const PIXEL_PALETTE = ['#0f172a', '#22d3ee', '#a855f7', '#f43f5e', '#f59e0b', '#10b981'];

const PIXEL_TEMPLATES: Array<{ name: LocalizedText; grid: string[] }> = [
  {
    name: { es: 'Corazón Neón', en: 'Neon Heart' },
    grid: [
      '00000000',
      '03300330',
      '33333333',
      '33333333',
      '03333330',
      '00333300',
      '00033000',
      '00000000',
    ],
  },
  {
    name: { es: 'Invasor Espacial', en: 'Space Invader' },
    grid: [
      '00100100',
      '00011000',
      '00111100',
      '01411410',
      '11111111',
      '10111101',
      '10100101',
      '00011000',
    ],
  },
  {
    name: { es: 'Corona Real', en: 'Royal Crown' },
    grid: [
      '00000000',
      '40044004',
      '40444404',
      '44422444',
      '44444444',
      '44444444',
      '04444440',
      '00000000',
    ],
  },
];

export class PixelPartyGame extends BaseGameSession {
  private grids = new Map<string, number[][]>();
  private showingReveal = false;
  private revealTimer = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('pixel-party', room, callbacks, 100);
    this.maxRounds = PIXEL_TEMPLATES.length;
    this.timeRemainingSec = 25;
  }

  protected onStart(): void {
    this.resetGrids();
  }

  private resetGrids(): void {
    this.grids.clear();
    for (const pid of this.getPlayerIds()) {
      this.grids.set(
        pid,
        Array.from({ length: 8 }, () => Array.from({ length: 8 }, () => 0))
      );
    }
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'pixel_set') return;
    const grid = this.grids.get(playerId);
    if (!grid) return;
    const x = Math.max(0, Math.min(7, input.x));
    const y = Math.max(0, Math.min(7, input.y));
    const colorIdx = PIXEL_PALETTE.indexOf(input.color);
    grid[y][x] = colorIdx >= 0 ? colorIdx : 1;
    this.callbacks.sendHaptic(playerId, 'tap');
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Desafío Pixel Party completado!', en: 'Pixel Party complete!' });
          return;
        }
        this.round += 1;
        this.resetGrids();
        this.showingReveal = false;
        this.timeRemainingSec = 25;
      }
      return;
    }

    this.timeRemainingSec -= dt;
    if (this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 2.5;
      const tmpl = PIXEL_TEMPLATES[this.round - 1];
      for (const pid of this.getPlayerIds()) {
        const g = this.grids.get(pid);
        if (!g) continue;
        let matches = 0;
        let targetCells = 0;
        for (let y = 0; y < 8; y += 1) {
          for (let x = 0; x < 8; x += 1) {
            const expected = Number(tmpl.grid[y][x]);
            if (expected !== 0) targetCells += 1;
            if (g[y][x] === expected) matches += 1;
          }
        }
        const pct = Math.round((matches / 64) * 100);
        const pts = Math.max(10, Math.round((matches / Math.max(1, targetCells + 20)) * 120));
        this.room.scores.recordAttempt(pid, pct >= 60, pts);
        this.callbacks.sendHaptic(pid, pct >= 60 ? 'score' : 'tap');
      }
      this.callbacks.broadcastSfx('score');
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'color_palette',
        roundKey: `${this.round}`,
        customData: {
          mode: 'pixel-party',
          palette: PIXEL_PALETTE,
          grid: this.grids.get(pid),
        },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const tmpl = PIXEL_TEMPLATES[this.round - 1];
    return {
      templateName: tmpl.name,
      templateGrid: tmpl.grid,
      palette: PIXEL_PALETTE,
      playerGrids: Object.fromEntries(this.grids.entries()),
      showingReveal: this.showingReveal,
    };
  }
}

interface DoodleShape {
  name: LocalizedText;
  checkpoints: Array<{ x: number; y: number }>;
}

const DOODLE_SHAPES: DoodleShape[] = [
  {
    name: { es: 'Triángulo', en: 'Triangle' },
    checkpoints: [
      { x: 0.5, y: 0.15 },
      { x: 0.85, y: 0.82 },
      { x: 0.15, y: 0.82 },
      { x: 0.5, y: 0.15 },
    ],
  },
  {
    name: { es: 'Rayo', en: 'Lightning Bolt' },
    checkpoints: [
      { x: 0.62, y: 0.12 },
      { x: 0.3, y: 0.5 },
      { x: 0.58, y: 0.5 },
      { x: 0.38, y: 0.88 },
    ],
  },
  {
    name: { es: 'Cuadrado', en: 'Square' },
    checkpoints: [
      { x: 0.2, y: 0.2 },
      { x: 0.8, y: 0.2 },
      { x: 0.8, y: 0.8 },
      { x: 0.2, y: 0.8 },
    ],
  },
  {
    name: { es: 'Estrella V', en: 'Chevron Star' },
    checkpoints: [
      { x: 0.2, y: 0.78 },
      { x: 0.5, y: 0.16 },
      { x: 0.8, y: 0.78 },
      { x: 0.16, y: 0.42 },
      { x: 0.84, y: 0.42 },
    ],
  },
  {
    name: { es: 'Diamante', en: 'Diamond' },
    checkpoints: [
      { x: 0.5, y: 0.12 },
      { x: 0.86, y: 0.5 },
      { x: 0.5, y: 0.88 },
      { x: 0.14, y: 0.5 },
    ],
  },
];

export class DoodleRaceGame extends BaseGameSession {
  private playerPoints = new Map<string, Array<{ x: number; y: number }>>();
  private hitCheckpoints = new Map<string, Set<number>>();
  private completedOrder: string[] = [];
  private roundPause = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('doodle-race', room, callbacks, 100);
    this.maxRounds = DOODLE_SHAPES.length;
    this.timeRemainingSec = 14;
  }

  protected onStart(): void {
    this.resetRound();
  }

  private resetRound(): void {
    this.playerPoints.clear();
    this.hitCheckpoints.clear();
    this.completedOrder = [];
    for (const pid of this.getPlayerIds()) {
      this.playerPoints.set(pid, []);
      this.hitCheckpoints.set(pid, new Set());
    }
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.roundPause > 0 || input.kind !== 'draw_stroke') return;
    if (input.isClear) {
      this.playerPoints.set(playerId, []);
      this.hitCheckpoints.set(playerId, new Set());
      return;
    }
    const pts = this.playerPoints.get(playerId) ?? [];
    const hit = this.hitCheckpoints.get(playerId) ?? new Set<number>();
    const shape = DOODLE_SHAPES[this.round - 1];

    for (const p of input.points) {
      pts.push(p);
      shape.checkpoints.forEach((cp, idx) => {
        if (Math.hypot(p.x - cp.x, p.y - cp.y) < 0.14) {
          hit.add(idx);
        }
      });
    }
    if (pts.length > 220) pts.splice(0, pts.length - 220);
    this.playerPoints.set(playerId, pts);
    this.hitCheckpoints.set(playerId, hit);

    if (hit.size >= shape.checkpoints.length && !this.completedOrder.includes(playerId)) {
      this.completedOrder.push(playerId);
      const ptsAward = Math.max(60, 140 - (this.completedOrder.length - 1) * 25);
      this.room.scores.recordAttempt(playerId, true, ptsAward);
      this.callbacks.sendHaptic(playerId, 'score');
      this.callbacks.broadcastSfx('score');
    }
  }

  protected onTick(dt: number): void {
    if (this.roundPause > 0) {
      this.roundPause -= dt;
      if (this.roundPause <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Doodle Race completado!', en: 'Doodle Race complete!' });
          return;
        }
        this.round += 1;
        this.resetRound();
        this.timeRemainingSec = 14;
      }
      return;
    }

    this.timeRemainingSec -= dt;
    const allDone = this.getPlayerIds().every((id) => this.completedOrder.includes(id));
    if (allDone || this.timeRemainingSec <= 0) {
      this.roundPause = 1.6;
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const shape = DOODLE_SHAPES[this.round - 1];
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'drawing_board',
        role: 'drawer',
        roundKey: `${this.round}`,
        locked: this.completedOrder.includes(pid),
        promptText: { es: `Traza: ${shape.name.es}`, en: `Trace: ${shape.name.en}` },
        customData: { checkpoints: shape.checkpoints },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const shape = DOODLE_SHAPES[this.round - 1];
    return {
      shapeName: shape.name,
      checkpoints: shape.checkpoints,
      playerStrokes: Object.fromEntries(this.playerPoints.entries()),
      completedIds: this.completedOrder,
    };
  }
}

const CLASH_COLORS = [
  { id: 'cyan', label: { es: 'CIAN', en: 'CYAN' }, hex: '#22d3ee' },
  { id: 'violet', label: { es: 'VIOLETA', en: 'VIOLET' }, hex: '#a855f7' },
  { id: 'rose', label: { es: 'ROSA', en: 'ROSE' }, hex: '#f43f5e' },
  { id: 'amber', label: { es: 'ÁMBAR', en: 'AMBER' }, hex: '#f59e0b' },
  { id: 'emerald', label: { es: 'VERDE', en: 'GREEN' }, hex: '#10b981' },
  { id: 'blue', label: { es: 'AZUL', en: 'BLUE' }, hex: '#3b82f6' },
];

export class ColorClashGame extends BaseGameSession {
  private wordColor = CLASH_COLORS[0];
  private inkColor = CLASH_COLORS[1];
  private askInk = true;
  private answered = new Map<string, { choiceId: string; responseMs: number }>();
  private roundStartedAt = 0;
  private revealTimer = 0;
  private showingReveal = false;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('color-clash', room, callbacks, 100);
    this.maxRounds = 10;
    this.timeRemainingSec = 7;
    this.rollChallenge();
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  private rollChallenge(): void {
    const a = CLASH_COLORS[Math.floor(Math.random() * CLASH_COLORS.length)];
    let b = CLASH_COLORS[Math.floor(Math.random() * CLASH_COLORS.length)];
    if (b.id === a.id) b = CLASH_COLORS[(CLASH_COLORS.indexOf(a) + 1) % CLASH_COLORS.length];
    this.wordColor = a;
    this.inkColor = b;
    this.askInk = Math.random() < 0.65;
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'answer' || this.answered.has(playerId)) return;
    this.answered.set(playerId, {
      choiceId: input.optionId,
      responseMs: Date.now() - this.roundStartedAt,
    });
    this.callbacks.sendHaptic(playerId, 'tap');
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Color Clash completado!', en: 'Color Clash complete!' });
          return;
        }
        this.round += 1;
        this.answered.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 7;
        this.rollChallenge();
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    if (this.getPlayerIds().every((id) => this.answered.has(id)) || this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 1.6;
      const expected = this.askInk ? this.inkColor.id : this.wordColor.id;
      for (const pid of this.getPlayerIds()) {
        const ans = this.answered.get(pid);
        if (ans && ans.choiceId === expected) {
          const speed = Math.max(0, Math.round((7000 - ans.responseMs) / 140));
          this.room.scores.recordAttempt(pid, true, 75 + speed, ans.responseMs);
          this.callbacks.sendHaptic(pid, 'score');
        } else {
          this.room.scores.recordAttempt(pid, false, ans ? -15 : 0, ans?.responseMs ?? 7000);
          this.callbacks.sendHaptic(pid, 'error');
        }
      }
      this.callbacks.broadcastSfx('score');
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'color_palette',
        locked: this.showingReveal || this.answered.has(pid),
        roundKey: `${this.round}`,
        customData: {
          mode: 'color-clash',
          colors: CLASH_COLORS,
        },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      wordLabel: this.wordColor.label,
      inkHex: this.inkColor.hex,
      askInk: this.askInk,
      expectedId: this.showingReveal ? (this.askInk ? this.inkColor.id : this.wordColor.id) : null,
      showingReveal: this.showingReveal,
    };
  }
}
