import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { WebSocketServer, type WebSocket } from 'ws';
import { parseClientMessage } from '../shared/protocol.js';
import { GAME_CATALOG } from '../shared/game-catalog/index.js';
import { RoomManager } from './room-manager.js';
import { createGameSession } from './game-registry.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export function getLanIpv4Addresses(): string[] {
  const nets = os.networkInterfaces();
  const ips: string[] = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal && !net.address.startsWith('169.254.')) {
        ips.push(net.address);
      }
    }
  }
  return ips;
}

export interface NexoraServerHandle {
  server: http.Server;
  wss: WebSocketServer;
  roomManager: RoomManager;
  port: number;
  close: () => Promise<void>;
}

export function createNexoraServer(opts?: { port?: number; host?: string; serveStatic?: boolean }): NexoraServerHandle {
  const app = express();
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });
  const roomManager = new RoomManager(createGameSession);

  // Per-socket sliding-window rate limiter (prevents message flooding)
  const rateWindows = new WeakMap<WebSocket, { count: number; windowStart: number }>();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'nexora-party',
      rooms: roomManager.getRoomCount(),
      games: GAME_CATALOG.length,
    });
  });

  app.get('/api/network-info', (req, res) => {
    const ips = getLanIpv4Addresses();
    const publicBase = process.env.PUBLIC_BASE_URL?.trim();
    const reqHost = req.headers.host || `localhost:${opts?.port ?? 3001}`;
    const portPart = reqHost.includes(':') ? reqHost.split(':')[1] : String(opts?.port ?? 3001);
    const protocol = req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http';
    const lanUrl = ips[0] ? `${protocol}://${ips[0]}:${portPart}` : `${protocol}://${reqHost}`;

    res.json({
      lanUrls: ips.map((ip) => `${protocol}://${ip}:${portPart}`),
      recommendedJoinBaseUrl: publicBase || lanUrl,
    });
  });

  app.get('/api/donation-config', (_req, res) => {
    res.json({
      enabled: process.env.VITE_MERCADOPAGO_ENABLED !== 'false',
      recipientName: process.env.VITE_MERCADOPAGO_RECIPIENT || 'Matías — NEXORA PARTY',
      alias: process.env.VITE_MERCADOPAGO_ALIAS || 'matias.q00',
      cvu: process.env.VITE_MERCADOPAGO_CVU || '',
      notifyEndpointUrl: process.env.VITE_DONATION_NOTIFY_URL || '',
      paymentLink: process.env.VITE_MERCADOPAGO_LINK || '',
      suggestedAmountsARS: [1000, 3000, 5000, 10000],
    });
  });

  // Serve compiled Vite SPA when available (production)
  const clientDistDir = path.resolve(__dirname, '../../client');
  const shouldServeStatic = opts?.serveStatic ?? fs.existsSync(path.join(clientDistDir, 'index.html'));
  if (shouldServeStatic && fs.existsSync(clientDistDir)) {
    app.use(express.static(clientDistDir));
    app.get('/{*splat}', (req, res, next) => {
      if (req.path.startsWith('/api/') || req.path.startsWith('/ws')) {
        next();
        return;
      }
      res.sendFile(path.join(clientDistDir, 'index.html'));
    });
  }

  wss.on('connection', (socket) => {
    rateWindows.set(socket, { count: 0, windowStart: Date.now() });

    socket.on('message', (rawBuf) => {
      const now = Date.now();
      const bucket = rateWindows.get(socket) ?? { count: 0, windowStart: now };
      if (now - bucket.windowStart > 1000) {
        bucket.count = 0;
        bucket.windowStart = now;
      }
      bucket.count += 1;
      rateWindows.set(socket, bucket);

      if (bucket.count > 90) {
        if (socket.readyState === 1) {
          socket.send(
            JSON.stringify({
              type: 'error',
              code: 'RATE_LIMITED',
              message: 'Demasiados mensajes enviados en poco tiempo.',
            })
          );
        }
        return;
      }

      const rawText = typeof rawBuf === 'string' ? rawBuf : rawBuf.toString('utf8');
      const msg = parseClientMessage(rawText);
      if (!msg) {
        if (socket.readyState === 1) {
          socket.send(
            JSON.stringify({
              type: 'error',
              code: 'INVALID_MESSAGE',
              message: 'Formato de mensaje inválido.',
            })
          );
        }
        return;
      }

      switch (msg.type) {
        case 'ping': {
          const ctx = roomManager.getSocketContext(socket);
          if (ctx?.role === 'player' && ctx.playerId) {
            const room = roomManager.getRoomById(ctx.roomId);
            const p = room?.players.getById(ctx.playerId);
            if (p) {
              p.latencyMs = Math.max(0, Math.min(999, Math.round((now - msg.clientTime) / 2)));
              p.lastSeenAt = now;
            }
          }
          if (socket.readyState === 1) {
            socket.send(JSON.stringify({ type: 'pong', clientTime: msg.clientTime, serverTime: now }));
          }
          break;
        }
        case 'host_create_room':
          if (!roomManager.createRoom(msg.gameId, socket)) {
            socket.send(
              JSON.stringify({ type: 'error', code: 'UNKNOWN_GAME', message: 'Juego no encontrado.' })
            );
          }
          break;
        case 'host_reattach':
          if (!roomManager.reattachHost(msg.roomId, msg.hostToken, socket)) {
            socket.send(
              JSON.stringify({ type: 'error', code: 'REATTACH_FAILED', message: 'No se pudo reconectar la sala.' })
            );
          }
          break;
        case 'host_start_game':
          roomManager.startGame(socket);
          break;
        case 'host_toggle_pause':
          roomManager.togglePause(socket, msg.paused);
          break;
        case 'host_rematch':
          roomManager.rematch(socket);
          break;
        case 'host_change_game':
          roomManager.changeGame(socket, msg.gameId);
          break;
        case 'host_kick_player':
          roomManager.kickPlayer(socket, msg.playerId);
          break;
        case 'host_return_lobby':
          roomManager.returnToLobby(socket);
          break;
        case 'host_close_room': {
          const ctx = roomManager.getSocketContext(socket);
          if (ctx?.role === 'host') roomManager.closeRoom(ctx.roomId);
          break;
        }
        case 'player_join':
          roomManager.joinPlayer(socket, msg);
          break;
        case 'player_reconnect':
          roomManager.reconnectPlayer(socket, msg.code, msg.sessionToken);
          break;
        case 'player_ready':
          roomManager.setPlayerReady(socket, msg.ready);
          break;
        case 'player_input':
          roomManager.handlePlayerInput(socket, msg.input);
          break;
      }
    });

    socket.on('close', () => {
      roomManager.handleSocketDisconnect(socket);
    });
  });

  const cleanupInterval = setInterval(() => {
    roomManager.cleanupAbandonedRooms();
  }, 60_000);

  const listenPort = opts?.port ?? Number(process.env.PORT || 3001);
  const listenHost = opts?.host ?? process.env.HOST ?? '0.0.0.0';

  server.listen(listenPort, listenHost, () => {
    const addr = server.address();
    const actualPort = typeof addr === 'object' && addr ? addr.port : listenPort;
    const ips = getLanIpv4Addresses();
    console.log(`\n[NEXORA PARTY] Server listening on http://${listenHost}:${actualPort}`);
    if (ips[0]) {
      console.log(`[NEXORA PARTY] LAN Smartphone Join URL: http://${ips[0]}:${actualPort}/join`);
    }
  });

  return {
    server,
    wss,
    roomManager,
    port: listenPort,
    close: async () => {
      clearInterval(cleanupInterval);
      for (const client of wss.clients) {
        client.terminate();
      }
      wss.close();
      await new Promise<void>((resolve) => server.close(() => resolve()));
    },
  };
}

// Start directly when executed as entrypoint
const isMain =
  process.argv[1] &&
  (path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url)) ||
    process.argv[1].endsWith('party-core.ts') ||
    process.argv[1].endsWith('party-core.js'));

if (isMain) {
  createNexoraServer();
}
