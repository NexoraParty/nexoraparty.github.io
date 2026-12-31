import { randomHex, type TransportSocket } from '../shared/isomorphicRandom.js';
import { PLAYER_COLORS, type DeviceStatus, type PlayerPublicState } from '../shared/types.js';

export interface ServerPlayer {
  id: string;
  slot: number;
  name: string;
  colorId: string;
  colorHex: string;
  sessionToken: string;
  socket: TransportSocket | null;
  deviceStatus: DeviceStatus;
  ready: boolean;
  latencyMs: number;
  deviceLabel?: string;
  hasSensors?: boolean;
  lastSeenAt: number;
  disconnectedAt: number | null;
}

export class PlayerManager {
  private players = new Map<string, ServerPlayer>();
  private tokenToPlayerId = new Map<string, string>();
  private readonly maxPlayers: number;

  constructor(maxPlayers = 4) {
    this.maxPlayers = maxPlayers;
  }

  get count(): number {
    return this.players.size;
  }

  getAll(): ServerPlayer[] {
    return Array.from(this.players.values()).sort((a, b) => a.slot - b.slot);
  }

  getById(playerId: string): ServerPlayer | undefined {
    return this.players.get(playerId);
  }

  getBySocket(socket: TransportSocket): ServerPlayer | undefined {
    for (const p of this.players.values()) {
      if (p.socket === socket) return p;
    }
    return undefined;
  }

  getByToken(sessionToken: string): ServerPlayer | undefined {
    const id = this.tokenToPlayerId.get(sessionToken);
    return id ? this.players.get(id) : undefined;
  }

  joinOrReconnect(params: {
    name: string;
    colorId: string;
    socket: TransportSocket;
    sessionToken?: string;
    deviceLabel?: string;
    hasSensors?: boolean;
  }): { ok: true; player: ServerPlayer; reconnected: boolean } | { ok: false; code: string; message: string } {
    if (params.sessionToken) {
      const existing = this.getByToken(params.sessionToken);
      if (existing) {
        existing.socket = params.socket;
        existing.deviceStatus = 'connected';
        existing.disconnectedAt = null;
        existing.lastSeenAt = Date.now();
        if (params.deviceLabel) existing.deviceLabel = params.deviceLabel;
        if (typeof params.hasSensors === 'boolean') existing.hasSensors = params.hasSensors;
        return { ok: true, player: existing, reconnected: true };
      }
    }

    if (this.players.size >= this.maxPlayers) {
      return { ok: false, code: 'ROOM_FULL', message: 'La sala está llena (máximo 4 jugadores).' };
    }

    const usedSlots = new Set(this.getAll().map((p) => p.slot));
    let slot = 0;
    while (usedSlots.has(slot) && slot < this.maxPlayers) slot += 1;

    const usedColors = new Set(this.getAll().map((p) => p.colorId));
    let colorOpt = PLAYER_COLORS.find((c) => c.id === params.colorId && !usedColors.has(c.id));
    if (!colorOpt) {
      colorOpt = PLAYER_COLORS.find((c) => !usedColors.has(c.id)) ?? PLAYER_COLORS[slot % PLAYER_COLORS.length];
    }

    const cleanName = this.makeUniqueName(params.name);
    const id = `p_${randomHex(6)}`;
    const sessionToken = randomHex(18);

    const player: ServerPlayer = {
      id,
      slot,
      name: cleanName,
      colorId: colorOpt.id,
      colorHex: colorOpt.hex,
      sessionToken,
      socket: params.socket,
      deviceStatus: 'connected',
      ready: false,
      latencyMs: 0,
      deviceLabel: params.deviceLabel,
      hasSensors: params.hasSensors,
      lastSeenAt: Date.now(),
      disconnectedAt: null,
    };

    this.players.set(id, player);
    this.tokenToPlayerId.set(sessionToken, id);
    return { ok: true, player, reconnected: false };
  }

  reconnectByToken(
    sessionToken: string,
    socket: TransportSocket
  ): { ok: true; player: ServerPlayer } | { ok: false; code: string; message: string } {
    const existing = this.getByToken(sessionToken);
    if (!existing) {
      return { ok: false, code: 'SESSION_NOT_FOUND', message: 'Sesión no encontrada o expirada.' };
    }
    existing.socket = socket;
    existing.deviceStatus = 'connected';
    existing.disconnectedAt = null;
    existing.lastSeenAt = Date.now();
    return { ok: true, player: existing };
  }

  markDisconnected(socket: TransportSocket): ServerPlayer | null {
    const player = this.getBySocket(socket);
    if (!player) return null;
    player.socket = null;
    player.deviceStatus = 'disconnected';
    player.disconnectedAt = Date.now();
    return player;
  }

  removePlayer(playerId: string): ServerPlayer | null {
    const player = this.players.get(playerId);
    if (!player) return null;
    this.players.delete(playerId);
    this.tokenToPlayerId.delete(player.sessionToken);
    return player;
  }

  pruneStaleDisconnected(graceMs = 90_000): number {
    const now = Date.now();
    let removed = 0;
    for (const p of this.players.values()) {
      if (p.deviceStatus === 'disconnected' && p.disconnectedAt && now - p.disconnectedAt > graceMs) {
        this.removePlayer(p.id);
        removed += 1;
      }
    }
    return removed;
  }

  resetReady(): void {
    for (const p of this.players.values()) {
      p.ready = false;
    }
  }

  toPublicList(scoreLookup: (id: string) => { score: number; roundWins: number }): PlayerPublicState[] {
    return this.getAll().map((p) => {
      const s = scoreLookup(p.id);
      return {
        id: p.id,
        slot: p.slot,
        name: p.name,
        colorId: p.colorId,
        colorHex: p.colorHex,
        deviceStatus: p.deviceStatus,
        ready: p.ready,
        score: s.score,
        roundWins: s.roundWins,
        latencyMs: p.latencyMs,
        deviceLabel: p.deviceLabel,
        hasSensors: p.hasSensors,
      };
    });
  }

  private makeUniqueName(rawName: string): string {
    const base = rawName.trim().slice(0, 16) || 'Jugador';
    const existing = new Set(this.getAll().map((p) => p.name.toLowerCase()));
    if (!existing.has(base.toLowerCase())) return base;
    let suffix = 2;
    while (existing.has(`${base} ${suffix}`.toLowerCase())) suffix += 1;
    return `${base.slice(0, 13)} ${suffix}`;
  }
}
