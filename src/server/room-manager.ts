import { getRandomBytes, randomHex, type TransportSocket } from '../shared/isomorphicRandom.js';
import { getGameById } from '../shared/game-catalog/index.js';
import type { ControllerInputPayload, ServerToClientMessage } from '../shared/protocol.js';
import type { GameSnapshot, MatchResults, RoomPhase, RoomPublicState } from '../shared/types.js';
import { PlayerManager } from './player-manager.js';
import { ScoreManager } from './score-manager.js';
import type { GameSessionRuntime } from './game-engine.js';

// Exclude visually ambiguous characters (0, O, 1, I, L)
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

export function generateRoomCode(existingCodes: Set<string>, length = 6): string {
  for (let attempt = 0; attempt < 40; attempt += 1) {
    let code = '';
    const bytes = getRandomBytes(length);
    for (let i = 0; i < length; i += 1) {
      code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    }
    if (!existingCodes.has(code)) return code;
  }
  return randomHex(4).toUpperCase().slice(0, 6);
}

export interface RoomRuntime {
  roomId: string;
  code: string;
  gameId: string;
  phase: RoomPhase;
  countdownSec: number;
  maxPlayers: number;
  createdAt: number;
  lastActivityAt: number;
  roundNumber: number;
  hostSocket: TransportSocket | null;
  hostToken: string;
  hostDisconnectedAt: number | null;
  players: PlayerManager;
  scores: ScoreManager;
  matchResults: MatchResults | null;
  activeGame: GameSessionRuntime | null;
  countdownTimer: ReturnType<typeof setInterval> | null;
}

export type GameFactory = (
  gameId: string,
  room: RoomRuntime,
  callbacks: {
    broadcastSnapshot: (snapshot: GameSnapshot) => void;
    sendHaptic: (playerId: string, pattern: 'tap' | 'score' | 'hit' | 'error' | 'victory') => void;
    broadcastSfx: (sound: string) => void;
    finishMatch: (results: MatchResults) => void;
  }
) => GameSessionRuntime;

export class RoomManager {
  private roomsById = new Map<string, RoomRuntime>();
  private roomsByCode = new Map<string, RoomRuntime>();
  private socketRole = new Map<TransportSocket, { roomId: string; role: 'host' | 'player'; playerId?: string }>();
  private readonly createGameRuntime: GameFactory;

  constructor(createGameRuntime: GameFactory) {
    this.createGameRuntime = createGameRuntime;
  }

  getRoomCount(): number {
    return this.roomsById.size;
  }

  getRoomByCode(code: string): RoomRuntime | undefined {
    return this.roomsByCode.get(code.toUpperCase());
  }

  getRoomById(roomId: string): RoomRuntime | undefined {
    return this.roomsById.get(roomId);
  }

  getSocketContext(socket: TransportSocket) {
    return this.socketRole.get(socket);
  }

  createRoom(gameId: string, hostSocket: TransportSocket): RoomRuntime | null {
    const game = getGameById(gameId);
    if (!game) return null;

    // Detach socket from any previous room it hosted
    const prev = this.socketRole.get(hostSocket);
    if (prev && prev.role === 'host') {
      this.closeRoom(prev.roomId, 'Host created a new room');
    }

    const existingCodes = new Set(this.roomsByCode.keys());
    const code = generateRoomCode(existingCodes);
    const roomId = `rm_${randomHex(8)}`;
    const hostToken = randomHex(18);

    const room: RoomRuntime = {
      roomId,
      code,
      gameId: game.id,
      phase: 'lobby',
      countdownSec: 0,
      maxPlayers: game.maxPlayers,
      createdAt: Date.now(),
      lastActivityAt: Date.now(),
      roundNumber: 0,
      hostSocket,
      hostToken,
      hostDisconnectedAt: null,
      players: new PlayerManager(game.maxPlayers),
      scores: new ScoreManager(),
      matchResults: null,
      activeGame: null,
      countdownTimer: null,
    };

    this.roomsById.set(roomId, room);
    this.roomsByCode.set(code, room);
    this.socketRole.set(hostSocket, { roomId, role: 'host' });

    this.send(hostSocket, {
      type: 'host_room_created',
      room: this.toPublicState(room),
      hostToken,
    });
    return room;
  }

  reattachHost(roomId: string, hostToken: string, hostSocket: TransportSocket): boolean {
    const room = this.roomsById.get(roomId);
    if (!room || room.hostToken !== hostToken) return false;
    room.hostSocket = hostSocket;
    room.hostDisconnectedAt = null;
    room.lastActivityAt = Date.now();
    this.socketRole.set(hostSocket, { roomId, role: 'host' });
    this.send(hostSocket, {
      type: 'host_room_created',
      room: this.toPublicState(room),
      hostToken: room.hostToken,
    });
    if (room.activeGame) {
      this.send(hostSocket, {
        type: 'game_state',
        snapshot: room.activeGame.getSnapshot(),
      });
    }
    return true;
  }

  joinPlayer(
    socket: TransportSocket,
    params: {
      code: string;
      name: string;
      colorId: string;
      sessionToken?: string;
      deviceLabel?: string;
      hasSensors?: boolean;
    }
  ): void {
    const room = this.getRoomByCode(params.code);
    if (!room) {
      this.send(socket, {
        type: 'error',
        code: 'ROOM_NOT_FOUND',
        message: 'Código de sala inválido o expirado.',
      });
      return;
    }

    const res = room.players.joinOrReconnect({
      name: params.name,
      colorId: params.colorId,
      socket,
      sessionToken: params.sessionToken,
      deviceLabel: params.deviceLabel,
      hasSensors: params.hasSensors,
    });

    if (!res.ok) {
      this.send(socket, { type: 'error', code: res.code, message: res.message });
      return;
    }

    room.lastActivityAt = Date.now();
    room.scores.ensurePlayer(this.playerPublic(room, res.player.id)!);
    this.socketRole.set(socket, { roomId: room.roomId, role: 'player', playerId: res.player.id });

    this.send(socket, {
      type: 'player_joined',
      room: this.toPublicState(room),
      playerId: res.player.id,
      sessionToken: res.player.sessionToken,
    });

    this.broadcastRoomState(room);

    if (room.phase === 'playing' && room.activeGame) {
      const snap = room.activeGame.getSnapshot();
      this.send(socket, { type: 'game_started', snapshot: snap });
      const prompt = snap.playerPrompts?.[res.player.id];
      if (prompt) {
        this.send(socket, { type: 'controller_prompt', prompt });
      }
    }
  }

  reconnectPlayer(socket: TransportSocket, code: string, sessionToken: string): void {
    const room = this.getRoomByCode(code);
    if (!room) {
      this.send(socket, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Sala no encontrada.' });
      return;
    }
    const res = room.players.reconnectByToken(sessionToken, socket);
    if (!res.ok) {
      this.send(socket, { type: 'error', code: res.code, message: res.message });
      return;
    }
    room.lastActivityAt = Date.now();
    this.socketRole.set(socket, { roomId: room.roomId, role: 'player', playerId: res.player.id });
    this.send(socket, {
      type: 'player_joined',
      room: this.toPublicState(room),
      playerId: res.player.id,
      sessionToken: res.player.sessionToken,
    });
    this.broadcastRoomState(room);

    if (room.phase === 'playing' && room.activeGame) {
      const snap = room.activeGame.getSnapshot();
      this.send(socket, { type: 'game_started', snapshot: snap });
      const prompt = snap.playerPrompts?.[res.player.id];
      if (prompt) {
        this.send(socket, { type: 'controller_prompt', prompt });
      }
    }
  }

  setPlayerReady(socket: TransportSocket, ready: boolean): void {
    const ctx = this.socketRole.get(socket);
    if (!ctx || ctx.role !== 'player' || !ctx.playerId) return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room) return;
    const player = room.players.getById(ctx.playerId);
    if (!player) return;
    player.ready = ready;
    room.lastActivityAt = Date.now();
    this.broadcastRoomState(room);
  }

  startGame(hostSocket: TransportSocket): void {
    const ctx = this.socketRole.get(hostSocket);
    if (!ctx || ctx.role !== 'host') return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room || room.hostSocket !== hostSocket) return;
    if (room.players.count < 1) {
      this.send(hostSocket, {
        type: 'error',
        code: 'NO_PLAYERS',
        message: 'Se requiere al menos 1 jugador conectado.',
      });
      return;
    }
    this.launchGame(room);
  }

  togglePause(hostSocket: TransportSocket, paused?: boolean): void {
    const ctx = this.socketRole.get(hostSocket);
    if (!ctx || ctx.role !== 'host') return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room || room.hostSocket !== hostSocket || room.phase !== 'playing' || !room.activeGame) return;
    const nextPaused = typeof paused === 'boolean' ? paused : !room.activeGame.isPaused();
    room.activeGame.setPaused(nextPaused);
    room.lastActivityAt = Date.now();
    this.broadcastRoomState(room);
  }

  rematch(hostSocket: TransportSocket): void {
    const ctx = this.socketRole.get(hostSocket);
    if (!ctx || ctx.role !== 'host') return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room || room.hostSocket !== hostSocket) return;
    this.launchGame(room);
  }

  changeGame(hostSocket: TransportSocket, gameId: string): void {
    const ctx = this.socketRole.get(hostSocket);
    if (!ctx || ctx.role !== 'host') return;
    const room = this.roomsById.get(ctx.roomId);
    const game = getGameById(gameId);
    if (!room || !game || room.hostSocket !== hostSocket) return;

    this.stopActiveGame(room);
    room.gameId = game.id;
    room.maxPlayers = game.maxPlayers;
    room.phase = 'lobby';
    room.matchResults = null;
    room.players.resetReady();
    room.scores.reset(room.players.toPublicList((id) => ({ score: room.scores.getScore(id), roundWins: room.scores.getRoundWins(id) })));
    room.lastActivityAt = Date.now();
    this.broadcastRoomState(room);
  }

  returnToLobby(hostSocket: TransportSocket): void {
    const ctx = this.socketRole.get(hostSocket);
    if (!ctx || ctx.role !== 'host') return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room || room.hostSocket !== hostSocket) return;

    this.stopActiveGame(room);
    room.phase = 'lobby';
    room.matchResults = null;
    room.players.resetReady();
    room.lastActivityAt = Date.now();
    this.broadcastRoomState(room);
  }

  kickPlayer(hostSocket: TransportSocket, playerId: string): void {
    const ctx = this.socketRole.get(hostSocket);
    if (!ctx || ctx.role !== 'host') return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room || room.hostSocket !== hostSocket) return;
    const kicked = room.players.removePlayer(playerId);
    if (!kicked) return;
    if (kicked.socket) {
      this.send(kicked.socket, { type: 'kicked', reason: 'Expulsado por el anfitrión.' });
      this.socketRole.delete(kicked.socket);
    }
    room.activeGame?.onPlayerRemoved?.(playerId);
    room.lastActivityAt = Date.now();
    this.broadcastRoomState(room);
  }

  handlePlayerInput(socket: TransportSocket, input: ControllerInputPayload): void {
    const ctx = this.socketRole.get(socket);
    if (!ctx || ctx.role !== 'player' || !ctx.playerId) return;
    const room = this.roomsById.get(ctx.roomId);
    if (!room || room.phase !== 'playing' || !room.activeGame || room.activeGame.isPaused()) return;
    const player = room.players.getById(ctx.playerId);
    if (player) player.lastSeenAt = Date.now();
    room.lastActivityAt = Date.now();
    room.activeGame.handleInput(ctx.playerId, input);
  }

  handleSocketDisconnect(socket: TransportSocket): void {
    const ctx = this.socketRole.get(socket);
    if (!ctx) return;
    this.socketRole.delete(socket);
    const room = this.roomsById.get(ctx.roomId);
    if (!room) return;

    if (ctx.role === 'host' && room.hostSocket === socket) {
      room.hostSocket = null;
      room.hostDisconnectedAt = Date.now();
      return;
    }

    if (ctx.role === 'player') {
      room.players.markDisconnected(socket);
      this.broadcastRoomState(room);
    }
  }

  closeRoom(roomId: string, reason = 'Sala cerrada por el anfitrión.'): void {
    const room = this.roomsById.get(roomId);
    if (!room) return;
    this.stopActiveGame(room);

    for (const p of room.players.getAll()) {
      if (p.socket) {
        this.send(p.socket, { type: 'room_closed', reason });
        this.socketRole.delete(p.socket);
      }
    }
    if (room.hostSocket) {
      this.send(room.hostSocket, { type: 'room_closed', reason });
      this.socketRole.delete(room.hostSocket);
    }
    this.roomsById.delete(room.roomId);
    this.roomsByCode.delete(room.code);
  }

  cleanupAbandonedRooms(maxIdleMs = 45 * 60_000, hostDisconnectGraceMs = 5 * 60_000): number {
    const now = Date.now();
    let closed = 0;
    for (const room of this.roomsById.values()) {
      room.players.pruneStaleDisconnected();
      const hostGone = room.hostDisconnectedAt !== null && now - room.hostDisconnectedAt > hostDisconnectGraceMs;
      const idleExpired = now - room.lastActivityAt > maxIdleMs;
      if (hostGone || idleExpired) {
        this.closeRoom(room.roomId, 'Sala cerrada por inactividad.');
        closed += 1;
      }
    }
    return closed;
  }

  private launchGame(room: RoomRuntime): void {
    this.stopActiveGame(room);
    room.matchResults = null;
    room.roundNumber += 1;
    room.lastActivityAt = Date.now();

    const publicPlayers = room.players.toPublicList(() => ({ score: 0, roundWins: 0 }));
    room.scores.reset(publicPlayers);

    room.phase = 'playing';
    room.countdownSec = 0;

    const runtime = this.createGameRuntime(room.gameId, room, {
      broadcastSnapshot: (snapshot) => {
        this.broadcastSnapshot(room, snapshot);
      },
      sendHaptic: (playerId, pattern) => {
        const p = room.players.getById(playerId);
        if (p?.socket) {
          this.send(p.socket, { type: 'haptic', event: { pattern } });
        }
      },
      broadcastSfx: (sound) => {
        if (room.hostSocket) {
          this.send(room.hostSocket, { type: 'sfx', sound });
        }
      },
      finishMatch: (results) => {
        this.stopActiveGame(room);
        room.phase = 'results';
        room.matchResults = results;
        const pubRoom = this.toPublicState(room);
        this.broadcastAll(room, { type: 'game_finished', results, room: pubRoom });
      },
    });

    room.activeGame = runtime;
    const initialSnap = runtime.getSnapshot();
    this.broadcastRoomState(room);
    this.broadcastAll(room, { type: 'game_started', snapshot: initialSnap });
    if (initialSnap.playerPrompts) {
      for (const p of room.players.getAll()) {
        const prompt = initialSnap.playerPrompts[p.id];
        if (prompt && p.socket) {
          this.send(p.socket, { type: 'controller_prompt', prompt });
        }
      }
    }
    runtime.start();
  }

  private stopActiveGame(room: RoomRuntime): void {
    if (room.countdownTimer) {
      clearInterval(room.countdownTimer);
      room.countdownTimer = null;
    }
    if (room.activeGame) {
      room.activeGame.stop();
      room.activeGame = null;
    }
  }

  private broadcastSnapshot(room: RoomRuntime, snapshot: GameSnapshot): void {
    if (room.hostSocket) {
      this.send(room.hostSocket, { type: 'game_state', snapshot });
    }
    // Send lightweight prompt updates + public room scores when prompts exist
    if (snapshot.playerPrompts) {
      for (const p of room.players.getAll()) {
        const prompt = snapshot.playerPrompts[p.id];
        if (prompt && p.socket) {
          this.send(p.socket, { type: 'controller_prompt', prompt });
        }
      }
    }
  }

  broadcastRoomState(room: RoomRuntime): void {
    const pub = this.toPublicState(room);
    this.broadcastAll(room, { type: 'room_state', room: pub });
  }

  private broadcastAll(room: RoomRuntime, msg: ServerToClientMessage): void {
    if (room.hostSocket) this.send(room.hostSocket, msg);
    for (const p of room.players.getAll()) {
      if (p.socket) this.send(p.socket, msg);
    }
  }

  private send(socket: TransportSocket, msg: ServerToClientMessage): void {
    if (socket.readyState === 1 /* OPEN */) {
      socket.send(JSON.stringify(msg));
    }
  }

  private playerPublic(room: RoomRuntime, playerId: string) {
    return room.players
      .toPublicList((id) => ({
        score: room.scores.getScore(id),
        roundWins: room.scores.getRoundWins(id),
      }))
      .find((p) => p.id === playerId);
  }

  toPublicState(room: RoomRuntime): RoomPublicState {
    return {
      roomId: room.roomId,
      code: room.code,
      gameId: room.gameId,
      phase: room.phase,
      paused: room.activeGame?.isPaused() ?? false,
      countdownSec: room.countdownSec,
      maxPlayers: room.maxPlayers,
      players: room.players.toPublicList((id) => ({
        score: room.scores.getScore(id),
        roundWins: room.scores.getRoundWins(id),
      })),
      createdAt: room.createdAt,
      roundNumber: room.roundNumber,
      matchResults: room.matchResults,
    };
  }
}
