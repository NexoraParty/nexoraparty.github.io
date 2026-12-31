import type {
  ControllerPromptState,
  GameSnapshot,
  HapticEvent,
  MatchResults,
  RoomPublicState,
} from './types.js';

export type ControllerInputPayload =
  | { kind: 'move'; x: number; y: number; source?: 'touch' | 'tilt' }
  | { kind: 'button'; action: string; pressed: boolean }
  | {
      kind: 'racket_imu';
      x: number;
      y: number;
      pitch: number;
      roll: number;
      swingPower: number;
      swingDirX: number;
      swingDirY: number;
      isSwing: boolean;
      source: 'imu' | 'touch';
    }
  | { kind: 'mic_level'; db: number; peak: boolean }
  | { kind: 'answer'; optionId: string }
  | { kind: 'text'; text: string }
  | {
      kind: 'draw_stroke';
      points: Array<{ x: number; y: number }>;
      color: string;
      size: number;
      isClear?: boolean;
      isUndo?: boolean;
    }
  | { kind: 'pixel_set'; x: number; y: number; color: string }
  | { kind: 'rhythm_hit'; lane: number; clientTimeMs: number }
  | { kind: 'drum_hit'; pad: string; velocity: number }
  | { kind: 'gesture'; direction: 'up' | 'down' | 'left' | 'right' | 'tap' | 'hold' }
  | { kind: 'puzzle_action'; actionType: string; payload?: Record<string, unknown> };

export type ClientToServerMessage =
  | { type: 'ping'; clientTime: number }
  | { type: 'host_create_room'; gameId: string }
  | { type: 'host_reattach'; roomId: string; hostToken: string }
  | { type: 'host_start_game' }
  | { type: 'host_toggle_pause'; paused?: boolean }
  | { type: 'host_rematch' }
  | { type: 'host_change_game'; gameId: string }
  | { type: 'host_kick_player'; playerId: string }
  | { type: 'host_return_lobby' }
  | { type: 'host_close_room' }
  | {
      type: 'player_join';
      code: string;
      name: string;
      colorId: string;
      sessionToken?: string;
      deviceLabel?: string;
      hasSensors?: boolean;
    }
  | { type: 'player_reconnect'; code: string; sessionToken: string }
  | { type: 'player_ready'; ready: boolean }
  | { type: 'player_input'; input: ControllerInputPayload };

export type ServerToClientMessage =
  | { type: 'pong'; clientTime: number; serverTime: number }
  | { type: 'error'; code: string; message: string }
  | { type: 'host_room_created'; room: RoomPublicState; hostToken: string }
  | { type: 'player_joined'; room: RoomPublicState; playerId: string; sessionToken: string }
  | { type: 'room_state'; room: RoomPublicState }
  | { type: 'room_closed'; reason: string }
  | { type: 'kicked'; reason: string }
  | { type: 'game_started'; snapshot: GameSnapshot }
  | { type: 'game_state'; snapshot: GameSnapshot }
  | { type: 'controller_prompt'; prompt: ControllerPromptState }
  | { type: 'haptic'; event: HapticEvent }
  | { type: 'sfx'; sound: string }
  | { type: 'game_finished'; results: MatchResults; room: RoomPublicState };

const MAX_STRING_LEN = 120;
const MAX_STROKE_POINTS = 150;

export function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

export function sanitizeShortString(v: unknown, maxLen = MAX_STRING_LEN): string {
  if (typeof v !== 'string') return '';
  return v.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, maxLen);
}

export function clampNumber(v: unknown, min: number, max: number, fallback = 0): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) return fallback;
  return Math.max(min, Math.min(max, v));
}

export function parseClientMessage(raw: string): ClientToServerMessage | null {
  if (raw.length > 32768) return null;
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!isPlainObject(data) || typeof data.type !== 'string') return null;

  switch (data.type) {
    case 'ping':
      return {
        type: 'ping',
        clientTime: clampNumber(data.clientTime, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      };
    case 'host_create_room': {
      const gameId = sanitizeShortString(data.gameId, 64);
      if (!gameId) return null;
      return { type: 'host_create_room', gameId };
    }
    case 'host_reattach': {
      const roomId = sanitizeShortString(data.roomId, 64);
      const hostToken = sanitizeShortString(data.hostToken, 128);
      if (!roomId || !hostToken) return null;
      return { type: 'host_reattach', roomId, hostToken };
    }
    case 'host_start_game':
      return { type: 'host_start_game' };
    case 'host_toggle_pause':
      return {
        type: 'host_toggle_pause',
        paused: typeof data.paused === 'boolean' ? data.paused : undefined,
      };
    case 'host_rematch':
      return { type: 'host_rematch' };
    case 'host_change_game': {
      const gameId = sanitizeShortString(data.gameId, 64);
      if (!gameId) return null;
      return { type: 'host_change_game', gameId };
    }
    case 'host_kick_player': {
      const playerId = sanitizeShortString(data.playerId, 64);
      if (!playerId) return null;
      return { type: 'host_kick_player', playerId };
    }
    case 'host_return_lobby':
      return { type: 'host_return_lobby' };
    case 'host_close_room':
      return { type: 'host_close_room' };
    case 'player_join': {
      const code = sanitizeShortString(data.code, 12).toUpperCase();
      const name = sanitizeShortString(data.name, 20);
      const colorId = sanitizeShortString(data.colorId, 24);
      if (!code || !name || !colorId) return null;
      return {
        type: 'player_join',
        code,
        name,
        colorId,
        sessionToken: sanitizeShortString(data.sessionToken, 128) || undefined,
        deviceLabel: sanitizeShortString(data.deviceLabel, 48) || undefined,
        hasSensors: typeof data.hasSensors === 'boolean' ? data.hasSensors : undefined,
      };
    }
    case 'player_reconnect': {
      const code = sanitizeShortString(data.code, 12).toUpperCase();
      const sessionToken = sanitizeShortString(data.sessionToken, 128);
      if (!code || !sessionToken) return null;
      return { type: 'player_reconnect', code, sessionToken };
    }
    case 'player_ready':
      return { type: 'player_ready', ready: Boolean(data.ready) };
    case 'player_input': {
      const validated = validateControllerInput(data.input);
      if (!validated) return null;
      return { type: 'player_input', input: validated };
    }
    default:
      return null;
  }
}

function validateControllerInput(raw: unknown): ControllerInputPayload | null {
  if (!isPlainObject(raw) || typeof raw.kind !== 'string') return null;
  switch (raw.kind) {
    case 'move':
      return {
        kind: 'move',
        x: clampNumber(raw.x, -1, 1, 0),
        y: clampNumber(raw.y, -1, 1, 0),
        source: raw.source === 'tilt' ? 'tilt' : 'touch',
      };
    case 'button': {
      const action = sanitizeShortString(raw.action, 32);
      if (!action) return null;
      return { kind: 'button', action, pressed: Boolean(raw.pressed) };
    }
    case 'racket_imu':
      return {
        kind: 'racket_imu',
        x: clampNumber(raw.x, -1, 1, 0),
        y: clampNumber(raw.y, -1, 1, 0),
        pitch: clampNumber(raw.pitch, -1.6, 1.6, 0),
        roll: clampNumber(raw.roll, -1.6, 1.6, 0),
        swingPower: clampNumber(raw.swingPower, 0, 2.5, 0),
        swingDirX: clampNumber(raw.swingDirX, -1, 1, 0),
        swingDirY: clampNumber(raw.swingDirY, -1, 1, 0),
        isSwing: Boolean(raw.isSwing),
        source: raw.source === 'imu' ? 'imu' : 'touch',
      };
    case 'mic_level':
      return {
        kind: 'mic_level',
        db: clampNumber(raw.db, 0, 1, 0),
        peak: Boolean(raw.peak),
      };
    case 'answer': {
      const optionId = sanitizeShortString(raw.optionId, 64);
      if (!optionId) return null;
      return { kind: 'answer', optionId };
    }
    case 'text': {
      const text = sanitizeShortString(raw.text, 64);
      if (!text) return null;
      return { kind: 'text', text };
    }
    case 'draw_stroke': {
      const isClear = Boolean(raw.isClear);
      const isUndo = Boolean(raw.isUndo);
      const color = sanitizeShortString(raw.color, 24) || '#22d3ee';
      const size = clampNumber(raw.size, 1, 32, 6);
      const points: Array<{ x: number; y: number }> = [];
      if (Array.isArray(raw.points)) {
        for (const p of raw.points.slice(0, MAX_STROKE_POINTS)) {
          if (isPlainObject(p)) {
            points.push({
              x: clampNumber(p.x, 0, 1, 0),
              y: clampNumber(p.y, 0, 1, 0),
            });
          }
        }
      }
      return { kind: 'draw_stroke', points, color, size, isClear, isUndo };
    }
    case 'pixel_set':
      return {
        kind: 'pixel_set',
        x: Math.floor(clampNumber(raw.x, 0, 15, 0)),
        y: Math.floor(clampNumber(raw.y, 0, 15, 0)),
        color: sanitizeShortString(raw.color, 24) || '#22d3ee',
      };
    case 'rhythm_hit':
      return {
        kind: 'rhythm_hit',
        lane: Math.floor(clampNumber(raw.lane, 0, 3, 0)),
        clientTimeMs: clampNumber(raw.clientTimeMs, 0, Number.MAX_SAFE_INTEGER, Date.now()),
      };
    case 'drum_hit': {
      const pad = sanitizeShortString(raw.pad, 24);
      if (!pad) return null;
      return { kind: 'drum_hit', pad, velocity: clampNumber(raw.velocity, 0.1, 1, 1) };
    }
    case 'gesture': {
      const dir = raw.direction;
      if (
        dir === 'up' ||
        dir === 'down' ||
        dir === 'left' ||
        dir === 'right' ||
        dir === 'tap' ||
        dir === 'hold'
      ) {
        return { kind: 'gesture', direction: dir };
      }
      return null;
    }
    case 'puzzle_action': {
      const actionType = sanitizeShortString(raw.actionType, 40);
      if (!actionType) return null;
      return {
        kind: 'puzzle_action',
        actionType,
        payload: isPlainObject(raw.payload) ? raw.payload : undefined,
      };
    }
    default:
      return null;
  }
}
