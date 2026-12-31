import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import WebSocket from 'ws';
import { GAME_CATALOG } from '../src/shared/game-catalog/index.js';
import { parseClientMessage, type ServerToClientMessage } from '../src/shared/protocol.js';
import {
  buildConnectPacket,
  buildPublishPacket,
  buildSubscribePacket,
  consumeMqttPackets,
} from '../src/client/multiplayer-network/mqttWssClient.js';
import { createNexoraServer, type NexoraServerHandle } from '../src/server/party-core.js';

function connectWs(port: number): Promise<WebSocket> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws`);
    ws.once('open', () => resolve(ws));
    ws.once('error', reject);
  });
}

function waitForMessage<T extends ServerToClientMessage['type']>(
  ws: WebSocket,
  type: T,
  predicate?: (msg: Extract<ServerToClientMessage, { type: T }>) => boolean,
  timeoutMs = 4000
): Promise<Extract<ServerToClientMessage, { type: T }>> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      ws.off('message', onMsg);
      reject(new Error(`Timeout waiting for ${type}`));
    }, timeoutMs);

    const onMsg = (buf: WebSocket.RawData) => {
      const parsed = parseClientMessageServer(buf);
      if (parsed && parsed.type === type) {
        const typed = parsed as Extract<ServerToClientMessage, { type: T }>;
        if (!predicate || predicate(typed)) {
          clearTimeout(timer);
          ws.off('message', onMsg);
          resolve(typed);
        }
      }
    };
    ws.on('message', onMsg);
  });
}

function parseClientMessageServer(buf: WebSocket.RawData): ServerToClientMessage | null {
  try {
    return JSON.parse(buf.toString()) as ServerToClientMessage;
  } catch {
    return null;
  }
}

describe('NEXORA PARTY — Core Infrastructure, Security & 30-Game Suite', () => {
  let srv: NexoraServerHandle;
  let port: number;

  beforeAll(async () => {
    srv = createNexoraServer({ port: 0, host: '127.0.0.1', serveStatic: false });
    await new Promise<void>((resolve) => {
      if (srv.server.listening) resolve();
      else srv.server.once('listening', () => resolve());
    });
    const addr = srv.server.address();
    port = typeof addr === 'object' && addr ? addr.port : 3001;
  });

  afterAll(async () => {
    await srv.close();
  });

  it('encodes and decodes MQTT-over-WSS packets including chunked and multi-byte payloads', () => {
    const conn = buildConnectPacket('nx_test_1');
    expect(conn[0]).toBe(0x10);
    const sub = buildSubscribePacket(7, 'nexora/v2/ABC123/c2h/+');
    expect(sub[0]).toBe(0x82);

    const longPayload = JSON.stringify({ type: 'player_join', code: 'ABC123', pad: 'x'.repeat(240) });
    const pub = buildPublishPacket('nexora/v2/ABC123/c2h/mob1', longPayload);
    const connack = new Uint8Array([0x20, 0x02, 0x00, 0x00]);

    const combined = new Uint8Array(connack.length + pub.length);
    combined.set(connack, 0);
    combined.set(pub, connack.length);

    // Simulate fragmented WebSocket delivery
    const part1 = combined.slice(0, 20);
    const part2 = combined.slice(20);
    const first = consumeMqttPackets(part1);
    expect(first.packets).toEqual([{ type: 'connack', returnCode: 0 }]);

    const merged = new Uint8Array(first.remaining.length + part2.length);
    merged.set(first.remaining, 0);
    merged.set(part2, first.remaining.length);
    const second = consumeMqttPackets(merged);
    expect(second.remaining.length).toBe(0);
    expect(second.packets).toEqual([
      {
        type: 'publish',
        topic: 'nexora/v2/ABC123/c2h/mob1',
        payload: longPayload,
      },
    ]);
  });

  it('has at least 30 distinct games in the catalog with valid metadata', () => {
    expect(GAME_CATALOG.length).toBeGreaterThanOrEqual(30);
    const ids = new Set(GAME_CATALOG.map((g) => g.id));
    expect(ids.size).toBe(GAME_CATALOG.length);
    for (const g of GAME_CATALOG) {
      expect(g.maxPlayers).toBeGreaterThanOrEqual(4);
      expect(g.title.length).toBeGreaterThan(2);
      expect(g.shortDescription.es.length).toBeGreaterThan(10);
      expect(g.shortDescription.en.length).toBeGreaterThan(10);
    }
  });

  it('rejects malformed protocol messages and prevents client score tampering', () => {
    expect(parseClientMessage('{invalid')).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'set_score', score: 99999 }))).toBeNull();
    expect(parseClientMessage(JSON.stringify({ type: 'player_input', input: { kind: 'move', x: 999, y: -999 } }))).toEqual({
      type: 'player_input',
      input: { kind: 'move', x: 1, y: -1, source: 'touch' },
    });
    expect(
      parseClientMessage(
        JSON.stringify({
          type: 'player_input',
          input: {
            kind: 'racket_imu',
            x: 0.4,
            y: 0.2,
            pitch: 0.3,
            roll: -0.2,
            swingPower: 1.5,
            swingDirX: 0.5,
            swingDirY: 0.2,
            isSwing: true,
            source: 'imu',
          },
        })
      )
    ).toEqual({
      type: 'player_input',
      input: {
        kind: 'racket_imu',
        x: 0.4,
        y: 0.2,
        pitch: 0.3,
        roll: -0.2,
        swingPower: 1.5,
        swingDirX: 0.5,
        swingDirY: 0.2,
        isSwing: true,
        source: 'imu',
      },
    });
    expect(
      parseClientMessage(JSON.stringify({ type: 'player_input', input: { kind: 'mic_level', db: 0.8, peak: true } }))
    ).toEqual({
      type: 'player_input',
      input: { kind: 'mic_level', db: 0.8, peak: true },
    });
  });

  it('supports 1 to 4 players joining, rejects 5th player, reconnects, kicks, and switches games', async () => {
    const host = await connectWs(port);
    const createdPromise = waitForMessage(host, 'host_room_created');
    host.send(JSON.stringify({ type: 'host_create_room', gameId: 'party-racing' }));
    const created = await createdPromise;

    expect(created.room.code).toMatch(/^[A-Z2-9]{6}$/);

    const players: WebSocket[] = [];
    const tokens: string[] = [];
    const playerIds: string[] = [];

    for (let i = 0; i < 4; i += 1) {
      const p = await connectWs(port);
      const joinedP = waitForMessage(p, 'player_joined');
      p.send(
        JSON.stringify({
          type: 'player_join',
          code: created.room.code,
          name: `Player${i + 1}`,
          colorId: ['cyan', 'violet', 'amber', 'rose'][i],
        })
      );
      const joined = await joinedP;
      players.push(p);
      tokens.push(joined.sessionToken);
      playerIds.push(joined.playerId);
      expect(joined.room.players.length).toBe(i + 1);
    }

    // 5th player should receive ROOM_FULL
    const fifth = await connectWs(port);
    const errP = waitForMessage(fifth, 'error');
    fifth.send(JSON.stringify({ type: 'player_join', code: created.room.code, name: 'Extra', colorId: 'emerald' }));
    const err = await errP;
    expect(err.code).toBe('ROOM_FULL');
    fifth.close();

    // Disconnect and reconnect Player 1 via sessionToken
    players[0].close();
    await new Promise((r) => setTimeout(r, 80));
    const reconnectedP1 = await connectWs(port);
    const reJoinedP = waitForMessage(reconnectedP1, 'player_joined');
    reconnectedP1.send(
      JSON.stringify({ type: 'player_reconnect', code: created.room.code, sessionToken: tokens[0] })
    );
    const reJoined = await reJoinedP;
    expect(reJoined.playerId).toBe(playerIds[0]);

    // Host kicks Player 4
    const kickedP = waitForMessage(players[3], 'kicked');
    host.send(JSON.stringify({ type: 'host_kick_player', playerId: playerIds[3] }));
    await kickedP;

    // Host switches game without rebuilding the room
    const roomStateP = waitForMessage(host, 'room_state', (m) => m.room.gameId === 'quiz-battle');
    host.send(JSON.stringify({ type: 'host_change_game', gameId: 'quiz-battle' }));
    const switched = await roomStateP;
    expect(switched.room.gameId).toBe('quiz-battle');
    expect(switched.room.code).toBe(created.room.code);
    expect(switched.room.players.length).toBe(3);

    reconnectedP1.close();
    players[1].close();
    players[2].close();
    players[3].close();
    host.close();
  });

  it('starts, receives live controller inputs, and broadcasts state for all 30 games', async () => {
    const host = await connectWs(port);
    const createdP = waitForMessage(host, 'host_room_created');
    host.send(JSON.stringify({ type: 'host_create_room', gameId: GAME_CATALOG[0].id }));
    const created = await createdP;

    const p1 = await connectWs(port);
    const p1Joined = waitForMessage(p1, 'player_joined');
    p1.send(JSON.stringify({ type: 'player_join', code: created.room.code, name: 'Tester1', colorId: 'cyan' }));
    await p1Joined;

    const p2 = await connectWs(port);
    const p2Joined = waitForMessage(p2, 'player_joined');
    p2.send(JSON.stringify({ type: 'player_join', code: created.room.code, name: 'Tester2', colorId: 'violet' }));
    await p2Joined;

    for (const game of GAME_CATALOG) {
      const changeWait = waitForMessage(host, 'room_state');
      host.send(JSON.stringify({ type: 'host_change_game', gameId: game.id }));
      const changed = await changeWait;
      expect(changed.room.gameId).toBe(game.id);

      const startedP = waitForMessage(host, 'game_started');
      const stateP = waitForMessage(host, 'game_state');
      host.send(JSON.stringify({ type: 'host_start_game' }));
      const started = await startedP;
      expect(started.snapshot.gameId).toBe(game.id);

      // Dispatch representative inputs for each controller type
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'move', x: 0.7, y: -0.4 } }));
      p1.send(
        JSON.stringify({
          type: 'player_input',
          input: {
            kind: 'racket_imu',
            x: 0.2,
            y: 0.1,
            pitch: 0.1,
            roll: -0.2,
            swingPower: 1.2,
            swingDirX: 0.3,
            swingDirY: 0.1,
            isSwing: true,
            source: 'imu',
          },
        })
      );
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'mic_level', db: 0.75, peak: true } }));
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'button', action: 'action', pressed: true } }));
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'answer', optionId: '0' } }));
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'rhythm_hit', lane: 0, clientTimeMs: Date.now() } }));
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'drum_hit', pad: 'kick', velocity: 1 } }));
      p1.send(JSON.stringify({ type: 'player_input', input: { kind: 'pixel_set', x: 1, y: 1, color: '#22d3ee' } }));
      p1.send(
        JSON.stringify({
          type: 'player_input',
          input: { kind: 'draw_stroke', points: [{ x: 0.2, y: 0.2 }, { x: 0.5, y: 0.5 }], color: '#22d3ee', size: 6 },
        })
      );
      p2.send(JSON.stringify({ type: 'player_input', input: { kind: 'text', text: 'TEST' } }));

      const liveState = await stateP;
      expect(liveState.snapshot.gameId).toBe(game.id);
      expect(liveState.snapshot.tick).toBeGreaterThanOrEqual(1);
    }

    // Verify pause & resume on Table Tennis Motion 3D
    const switchTT = waitForMessage(host, 'room_state', (m) => m.room.gameId === 'mini-tennis');
    host.send(JSON.stringify({ type: 'host_change_game', gameId: 'mini-tennis' }));
    await switchTT;
    const startTT = waitForMessage(host, 'game_started', (m) => m.snapshot.gameId === 'mini-tennis');
    host.send(JSON.stringify({ type: 'host_start_game' }));
    await startTT;
    const pausedP = waitForMessage(host, 'game_state', (m) => m.snapshot.paused === true);
    host.send(JSON.stringify({ type: 'host_toggle_pause', paused: true }));
    const pausedSnap = await pausedP;
    expect(pausedSnap.snapshot.paused).toBe(true);
    const resumedP = waitForMessage(host, 'game_state', (m) => m.snapshot.paused === false);
    host.send(JSON.stringify({ type: 'host_toggle_pause', paused: false }));
    const resumedSnap = await resumedP;
    expect(resumedSnap.snapshot.paused).toBe(false);

    p1.close();
    p2.close();
    host.close();
  }, 20000);
});
