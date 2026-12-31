import type { MatchResults, PlayerPublicState, ScoreBreakdown, LocalizedText } from '../shared/types.js';

export interface PlayerScoreRecord {
  playerId: string;
  playerName: string;
  colorHex: string;
  points: number;
  correctActions: number;
  totalActions: number;
  responseTimesMs: number[];
  objectivesCompleted: number;
  roundWins: number;
  penalties: number;
}

/**
 * Authoritative server-side ScoreManager.
 * Clients cannot mutate scores; only validated game engine events update records.
 */
export class ScoreManager {
  private records = new Map<string, PlayerScoreRecord>();
  private matchStartTime = Date.now();

  reset(players: PlayerPublicState[]): void {
    this.records.clear();
    this.matchStartTime = Date.now();
    for (const p of players) {
      this.records.set(p.id, {
        playerId: p.id,
        playerName: p.name,
        colorHex: p.colorHex,
        points: 0,
        correctActions: 0,
        totalActions: 0,
        responseTimesMs: [],
        objectivesCompleted: 0,
        roundWins: 0,
        penalties: 0,
      });
    }
  }

  ensurePlayer(player: PlayerPublicState): void {
    if (!this.records.has(player.id)) {
      this.records.set(player.id, {
        playerId: player.id,
        playerName: player.name,
        colorHex: player.colorHex,
        points: 0,
        correctActions: 0,
        totalActions: 0,
        responseTimesMs: [],
        objectivesCompleted: 0,
        roundWins: 0,
        penalties: 0,
      });
    }
  }

  addPoints(playerId: string, delta: number, opts?: { objective?: boolean; responseMs?: number }): void {
    const rec = this.records.get(playerId);
    if (!rec) return;
    const safeDelta = Math.round(delta);
    rec.points = Math.max(0, rec.points + safeDelta);
    if (safeDelta > 0) {
      rec.correctActions += 1;
    }
    rec.totalActions += 1;
    if (opts?.objective) rec.objectivesCompleted += 1;
    if (typeof opts?.responseMs === 'number' && opts.responseMs >= 0) {
      rec.responseTimesMs.push(Math.round(opts.responseMs));
    }
  }

  recordAttempt(playerId: string, success: boolean, points = 0, responseMs?: number): void {
    const rec = this.records.get(playerId);
    if (!rec) return;
    rec.totalActions += 1;
    if (success) {
      rec.correctActions += 1;
      rec.points = Math.max(0, rec.points + Math.round(points));
      rec.objectivesCompleted += 1;
    } else if (points < 0) {
      rec.penalties += Math.abs(Math.round(points));
      rec.points = Math.max(0, rec.points + Math.round(points));
    }
    if (typeof responseMs === 'number' && responseMs >= 0) {
      rec.responseTimesMs.push(Math.round(responseMs));
    }
  }

  addPenalty(playerId: string, penaltyPoints: number): void {
    const rec = this.records.get(playerId);
    if (!rec) return;
    const p = Math.max(0, Math.round(penaltyPoints));
    rec.penalties += p;
    rec.points = Math.max(0, rec.points - p);
  }

  addRoundWin(playerId: string, bonusPoints = 0): void {
    const rec = this.records.get(playerId);
    if (!rec) return;
    rec.roundWins += 1;
    if (bonusPoints > 0) {
      rec.points += Math.round(bonusPoints);
    }
  }

  getScore(playerId: string): number {
    return this.records.get(playerId)?.points ?? 0;
  }

  getRoundWins(playerId: string): number {
    return this.records.get(playerId)?.roundWins ?? 0;
  }

  buildMatchResults(
    gameId: string,
    summaryText: LocalizedText,
    opts?: { isCoopVictory?: boolean; overrideWinnerIds?: string[] }
  ): MatchResults {
    const list = Array.from(this.records.values()).sort((a, b) => {
      if (b.points !== a.points) return b.points - a.points;
      if (b.roundWins !== a.roundWins) return b.roundWins - a.roundWins;
      return b.objectivesCompleted - a.objectivesCompleted;
    });

    const topScore = list[0]?.points ?? 0;
    const winnerIds =
      opts?.overrideWinnerIds ??
      (opts?.isCoopVictory
        ? list.map((r) => r.playerId)
        : list.filter((r) => r.points === topScore).map((r) => r.playerId));

    const rankings: ScoreBreakdown[] = list.map((rec, idx) => {
      const avgResponseMs =
        rec.responseTimesMs.length > 0
          ? Math.round(rec.responseTimesMs.reduce((s, n) => s + n, 0) / rec.responseTimesMs.length)
          : 0;
      const accuracyPct =
        rec.totalActions > 0 ? Math.round((rec.correctActions / rec.totalActions) * 100) : 100;
      return {
        playerId: rec.playerId,
        playerName: rec.playerName,
        colorHex: rec.colorHex,
        totalScore: rec.points,
        pointsEarned: rec.points,
        accuracyPct,
        avgResponseMs,
        objectivesCompleted: rec.objectivesCompleted,
        roundWins: rec.roundWins,
        penalties: rec.penalties,
        rank: idx + 1,
        isWinner: winnerIds.includes(rec.playerId),
      };
    });

    return {
      gameId,
      winnerIds,
      isCoopVictory: opts?.isCoopVictory,
      summaryText,
      rankings,
      durationSec: Math.max(1, Math.round((Date.now() - this.matchStartTime) / 1000)),
    };
  }
}
