import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState } from '../../shared/types.js';

interface BeatNote {
  id: number;
  lane: number;
  targetMs: number;
  hitBy: string[];
}

export class BeatBattleGame extends BaseGameSession {
  private notes: BeatNote[] = [];
  private startTimeMs = 0;
  private combos = new Map<string, number>();
  private lastJudgments = new Map<string, { label: string; at: number }>();

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('beat-battle', room, callbacks, 40);
    this.timeRemainingSec = 50;
  }

  protected onStart(): void {
    this.startTimeMs = Date.now();
    // Generate 50s chart at ~115 BPM (every 520ms)
    let id = 1;
    for (let t = 2200; t < 48500; t += 540) {
      const lane = (id * 3 + Math.floor(Math.random() * 4)) % 4;
      this.notes.push({ id: id++, lane, targetMs: t, hitBy: [] });
    }
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (input.kind === 'mic_level' && input.peak) {
      this.room.scores.addPoints(playerId, 12, { objective: true });
      this.callbacks.sendHaptic(playerId, 'tap');
      return;
    }
    if (input.kind !== 'rhythm_hit') return;
    const elapsed = Date.now() - this.startTimeMs;
    const match = this.notes.find(
      (n) =>
        n.lane === input.lane &&
        !n.hitBy.includes(playerId) &&
        Math.abs(n.targetMs - elapsed) <= 220
    );
    if (match) {
      match.hitBy.push(playerId);
      const err = Math.abs(match.targetMs - elapsed);
      const combo = (this.combos.get(playerId) ?? 0) + 1;
      this.combos.set(playerId, combo);
      const base = err <= 100 ? 35 : 20;
      const feverMult = combo >= 5 ? 2 : 1;
      const pts = (base + Math.min(20, combo * 2)) * feverMult;
      this.lastJudgments.set(playerId, {
        label: err <= 100 ? (feverMult > 1 ? `FEVER x${combo}!` : 'PERFECT!') : 'GOOD!',
        at: Date.now(),
      });
      this.room.scores.recordAttempt(playerId, true, pts, err);
      this.callbacks.sendHaptic(playerId, 'score');
      this.callbacks.broadcastSfx(`note_${input.lane}`);
    } else {
      this.combos.set(playerId, 0);
      this.lastJudgments.set(playerId, { label: 'MISS', at: Date.now() });
      this.room.scores.recordAttempt(playerId, false, -5);
      this.callbacks.sendHaptic(playerId, 'error');
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    if (this.timeRemainingSec <= 0) {
      this.endGame({ es: '¡Pista rítmica completada!', en: 'Beat Battle track complete!' });
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'rhythm_lanes',
        customData: { mode: 'beat-battle', combo: this.combos.get(pid) ?? 0 },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const elapsedMs = Date.now() - this.startTimeMs;
    const visibleNotes = this.notes.filter(
      (n) => n.targetMs >= elapsedMs - 300 && n.targetMs <= elapsedMs + 2400
    );
    return {
      elapsedMs,
      notes: visibleNotes,
      combos: Object.fromEntries(this.combos.entries()),
      judgments: Object.fromEntries(
        Array.from(this.lastJudgments.entries()).filter(([, v]) => Date.now() - v.at < 900)
      ),
    };
  }
}

export class RhythmRushGame extends BaseGameSession {
  private sequence: number[] = [];
  private demoPhase = true;
  private demoIdx = 0;
  private demoTimer = 0;
  private playerInputs = new Map<string, number[]>();
  private completedPlayers = new Set<string>();

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('rhythm-rush', room, callbacks, 80);
    this.maxRounds = 5;
    this.timeRemainingSec = 14;
    this.generateSequence(3);
  }

  private generateSequence(len: number): void {
    this.sequence = Array.from({ length: len }, () => Math.floor(Math.random() * 4));
    this.demoPhase = true;
    this.demoIdx = 0;
    this.demoTimer = 0.65;
    this.playerInputs.clear();
    this.completedPlayers.clear();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.demoPhase || this.completedPlayers.has(playerId) || input.kind !== 'rhythm_hit') return;
    const arr = this.playerInputs.get(playerId) ?? [];
    const expectedLane = this.sequence[arr.length];
    if (input.lane === expectedLane) {
      arr.push(input.lane);
      this.playerInputs.set(playerId, arr);
      this.callbacks.sendHaptic(playerId, 'tap');
      this.callbacks.broadcastSfx(`note_${input.lane}`);
      if (arr.length >= this.sequence.length) {
        this.completedPlayers.add(playerId);
        this.room.scores.recordAttempt(playerId, true, 75 + this.round * 15);
        this.callbacks.sendHaptic(playerId, 'score');
      }
    } else {
      this.playerInputs.set(playerId, []);
      this.room.scores.recordAttempt(playerId, false, -10);
      this.callbacks.sendHaptic(playerId, 'error');
    }
  }

  protected onTick(dt: number): void {
    if (this.demoPhase) {
      this.demoTimer -= dt;
      if (this.demoTimer <= 0) {
        if (this.demoIdx < this.sequence.length) {
          this.callbacks.broadcastSfx(`note_${this.sequence[this.demoIdx]}`);
          this.demoIdx += 1;
          this.demoTimer = 0.58;
        } else {
          this.demoPhase = false;
          this.timeRemainingSec = 10 + this.round * 2;
        }
      }
      return;
    }

    this.timeRemainingSec -= dt;
    const allDone = this.getPlayerIds().every((id) => this.completedPlayers.has(id));
    if (allDone || this.timeRemainingSec <= 0) {
      if (this.round >= this.maxRounds) {
        this.endGame({ es: '¡Rhythm Rush completado!', en: 'Rhythm Rush complete!' });
        return;
      }
      this.round += 1;
      this.generateSequence(2 + this.round);
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'rhythm_lanes',
        locked: this.demoPhase || this.completedPlayers.has(pid),
        roundKey: `${this.round}`,
        promptText: this.demoPhase
          ? { es: 'Escucha y observa el patrón...', en: 'Watch and listen to the pattern...' }
          : { es: '¡Repite el patrón!', en: 'Repeat the pattern!' },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    return {
      demoPhase: this.demoPhase,
      activeDemoPad: this.demoPhase && this.demoIdx > 0 ? this.sequence[this.demoIdx - 1] : null,
      sequenceLength: this.sequence.length,
      completedIds: Array.from(this.completedPlayers),
    };
  }
}

const DRUM_PADS = ['kick', 'snare', 'hihat', 'crash'] as const;

export class DrumPartyGame extends BaseGameSession {
  private cues: Array<{ id: number; pad: string; targetMs: number; hit: boolean }> = [];
  private startTimeMs = 0;
  private groove = 50;
  private padAssignments = new Map<string, string[]>();
  private recentHits: Array<{ pad: string; playerId: string; at: number }> = [];

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('drum-party', room, callbacks, 50);
    this.timeRemainingSec = 45;
  }

  protected onStart(): void {
    this.startTimeMs = Date.now();
    const ids = this.getPlayerIds();
    if (ids.length === 1) {
      this.padAssignments.set(ids[0], [...DRUM_PADS]);
    } else if (ids.length === 2) {
      this.padAssignments.set(ids[0], ['kick', 'hihat']);
      this.padAssignments.set(ids[1], ['snare', 'crash']);
    } else {
      ids.forEach((id, i) => {
        this.padAssignments.set(id, [DRUM_PADS[i % DRUM_PADS.length]]);
      });
    }

    let id = 1;
    for (let t = 2000; t < 43500; t += 600) {
      const pad = DRUM_PADS[(id - 1) % DRUM_PADS.length];
      this.cues.push({ id: id++, pad, targetMs: t, hit: false });
    }
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (input.kind === 'mic_level' && input.peak) {
      this.groove = Math.min(100, this.groove + 3);
      this.room.scores.addPoints(playerId, 15, { objective: true });
      this.callbacks.broadcastSfx('drum_crash');
      return;
    }
    if (input.kind !== 'drum_hit') return;
    this.callbacks.broadcastSfx(`drum_${input.pad}`);
    this.recentHits.push({ pad: input.pad, playerId, at: Date.now() });
    if (this.recentHits.length > 12) this.recentHits.shift();

    const elapsed = Date.now() - this.startTimeMs;
    const cue = this.cues.find(
      (c) => !c.hit && c.pad === input.pad && Math.abs(c.targetMs - elapsed) <= 260
    );
    if (cue) {
      cue.hit = true;
      this.groove = Math.min(100, this.groove + 6);
      this.room.scores.recordAttempt(playerId, true, 40, Math.abs(cue.targetMs - elapsed));
      this.callbacks.sendHaptic(playerId, 'score');
    } else {
      this.callbacks.sendHaptic(playerId, 'tap');
    }
  }

  protected onTick(dt: number): void {
    this.timeRemainingSec -= dt;
    const elapsed = Date.now() - this.startTimeMs;
    for (const c of this.cues) {
      if (!c.hit && c.targetMs < elapsed - 280) {
        c.hit = true;
        this.groove = Math.max(0, this.groove - 3);
      }
    }
    if (this.timeRemainingSec <= 0) {
      const coopWin = this.groove >= 50;
      this.endGame(
        {
          es: coopWin ? `¡Groove grupal logrado (${this.groove}%)!` : `Groove final: ${this.groove}%`,
          en: coopWin ? `Band groove achieved (${this.groove}%)!` : `Final groove: ${this.groove}%`,
        },
        { isCoopVictory: coopWin }
      );
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'drum_kit',
        customData: { assignedPads: this.padAssignments.get(pid) ?? [...DRUM_PADS] },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const elapsedMs = Date.now() - this.startTimeMs;
    return {
      elapsedMs,
      groove: this.groove,
      cues: this.cues.filter((c) => c.targetMs >= elapsedMs - 300 && c.targetMs <= elapsedMs + 2200),
      recentHits: this.recentHits.filter((h) => Date.now() - h.at < 400),
    };
  }
}
