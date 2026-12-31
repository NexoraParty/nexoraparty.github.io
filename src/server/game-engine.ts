import type { ControllerInputPayload } from '../shared/protocol.js';
import type {
  ControllerPromptState,
  GameSnapshot,
  HapticEvent,
  LocalizedText,
  MatchResults,
} from '../shared/types.js';
import type { RoomRuntime } from './room-manager.js';

export interface GameRuntimeCallbacks {
  broadcastSnapshot: (snapshot: GameSnapshot) => void;
  sendHaptic: (playerId: string, pattern: HapticEvent['pattern']) => void;
  broadcastSfx: (sound: string) => void;
  finishMatch: (results: MatchResults) => void;
}

export interface GameSessionRuntime {
  start(): void;
  stop(): void;
  setPaused(paused: boolean): void;
  isPaused(): boolean;
  handleInput(playerId: string, input: ControllerInputPayload): void;
  getSnapshot(): GameSnapshot;
  onPlayerRemoved?(playerId: string): void;
}

export abstract class BaseGameSession implements GameSessionRuntime {
  protected readonly gameId: string;
  protected readonly room: RoomRuntime;
  protected readonly callbacks: GameRuntimeCallbacks;
  protected tickCount = 0;
  protected phase: GameSnapshot['phase'] = 'active';
  protected round = 1;
  protected maxRounds = 1;
  protected timeRemainingSec = 60;
  protected banner?: LocalizedText;
  protected stopped = false;
  protected paused = false;
  private loopTimer: ReturnType<typeof setInterval> | null = null;
  private lastTickAt = Date.now();
  private tickMs: number;

  constructor(gameId: string, room: RoomRuntime, callbacks: GameRuntimeCallbacks, tickMs = 50) {
    this.gameId = gameId;
    this.room = room;
    this.callbacks = callbacks;
    this.tickMs = tickMs;
  }

  start(): void {
    this.onStart();
    this.lastTickAt = Date.now();
    this.loopTimer = setInterval(() => {
      if (this.stopped) return;
      const now = Date.now();
      if (this.paused) {
        this.lastTickAt = now;
        return;
      }
      const dt = Math.min(0.15, (now - this.lastTickAt) / 1000);
      this.lastTickAt = now;
      this.tickCount += 1;
      this.onTick(dt, now);
      if (!this.stopped) {
        this.callbacks.broadcastSnapshot(this.getSnapshot());
      }
    }, this.tickMs);
  }

  setPaused(paused: boolean): void {
    this.paused = paused;
    this.lastTickAt = Date.now();
    if (!this.stopped) {
      this.callbacks.broadcastSnapshot(this.getSnapshot());
    }
  }

  isPaused(): boolean {
    return this.paused;
  }

  stop(): void {
    this.stopped = true;
    if (this.loopTimer) {
      clearInterval(this.loopTimer);
      this.loopTimer = null;
    }
    this.onStop();
  }

  protected onStart(): void {}
  protected onStop(): void {}
  protected abstract onTick(dt: number, nowMs: number): void;
  abstract handleInput(playerId: string, input: ControllerInputPayload): void;
  protected abstract buildState(): Record<string, unknown>;
  protected buildPlayerPrompts(): Record<string, ControllerPromptState> | undefined {
    return undefined;
  }

  getSnapshot(): GameSnapshot {
    return {
      gameId: this.gameId,
      tick: this.tickCount,
      phase: this.phase,
      paused: this.paused,
      timeRemainingSec: Math.max(0, Math.ceil(this.timeRemainingSec)),
      round: this.round,
      maxRounds: this.maxRounds,
      banner: this.banner,
      state: this.buildState(),
      playerPrompts: this.buildPlayerPrompts(),
    };
  }

  protected endGame(
    summaryText: LocalizedText,
    opts?: { isCoopVictory?: boolean; overrideWinnerIds?: string[] }
  ): void {
    if (this.stopped) return;
    this.phase = 'finished';
    const results = this.room.scores.buildMatchResults(this.gameId, summaryText, opts);
    for (const r of results.rankings) {
      if (r.isWinner) {
        this.callbacks.sendHaptic(r.playerId, 'victory');
      }
    }
    this.callbacks.broadcastSfx(opts?.isCoopVictory === false ? 'defeat' : 'victory');
    this.callbacks.finishMatch(results);
  }

  protected getPlayerIds(): string[] {
    return this.room.players.getAll().map((p) => p.id);
  }
}
