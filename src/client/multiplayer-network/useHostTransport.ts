import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import { createGameSession } from '../../server/game-registry.js';
import { RoomManager } from '../../server/room-manager.js';
import type { TransportSocket } from '../../shared/isomorphicRandom.js';
import { parseClientMessage, type ClientToServerMessage, type ServerToClientMessage } from '../../shared/protocol.js';
import { MqttWssClient } from './mqttWssClient.js';

export type HostConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export const PEER_ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
  {
    urls: 'turn:openrelay.metered.ca:80',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
  {
    urls: 'turn:openrelay.metered.ca:443?transport=tcp',
    username: 'openrelayproject',
    credential: 'openrelayproject',
  },
];

export function useHostTransport(onMessage: (msg: ServerToClientMessage) => void) {
  const [status, setStatus] = useState<HostConnectionStatus>('connected');
  const [peerReadyCode, setPeerReadyCode] = useState<string | null>(null);
  const [wssReadyCode, setWssReadyCode] = useState<string | null>(null);
  const [peerError, setPeerError] = useState<string | null>(null);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const roomManagerRef = useRef<RoomManager | null>(null);
  const peerRef = useRef<Peer | null>(null);
  const mqttRef = useRef<MqttWssClient | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const activeCodeRef = useRef<string | null>(null);
  const simSocketsRef = useRef<Map<string, TransportSocket>>(new Map());
  const wssSocketsRef = useRef<Map<string, TransportSocket>>(new Map());

  if (!roomManagerRef.current) {
    roomManagerRef.current = new RoomManager(createGameSession);
  }

  const hostSocketRef = useRef<TransportSocket>({
    readyState: 1,
    send: (raw: string) => {
      try {
        const parsed = JSON.parse(raw) as ServerToClientMessage;
        onMessageRef.current(parsed);
      } catch {
        // ignore
      }
    },
  });

  const handleIncomingPacket = useCallback(
    (rawText: string, remoteSocket: TransportSocket, rateBucket: { count: number; windowStart: number }) => {
      const now = Date.now();
      if (now - rateBucket.windowStart > 1000) {
        rateBucket.count = 0;
        rateBucket.windowStart = now;
      }
      rateBucket.count += 1;
      if (rateBucket.count > 100) {
        remoteSocket.send(
          JSON.stringify({ type: 'error', code: 'RATE_LIMITED', message: 'Demasiados mensajes enviados.' })
        );
        return;
      }

      const msg = parseClientMessage(rawText);
      if (!msg) return;

      const rm = roomManagerRef.current!;
      switch (msg.type) {
        case 'ping': {
          const ctx = rm.getSocketContext(remoteSocket);
          if (ctx?.role === 'player' && ctx.playerId) {
            const room = rm.getRoomById(ctx.roomId);
            const p = room?.players.getById(ctx.playerId);
            if (p) {
              p.latencyMs = Math.max(1, Math.min(999, Math.round((now - msg.clientTime) / 2)));
              p.lastSeenAt = now;
            }
          }
          remoteSocket.send(JSON.stringify({ type: 'pong', clientTime: msg.clientTime, serverTime: now }));
          break;
        }
        case 'player_join':
          rm.joinPlayer(remoteSocket, msg);
          break;
        case 'player_reconnect':
          rm.reconnectPlayer(remoteSocket, msg.code, msg.sessionToken);
          break;
        case 'player_ready':
          rm.setPlayerReady(remoteSocket, msg.ready);
          break;
        case 'player_input':
          rm.handlePlayerInput(remoteSocket, msg.input);
          break;
      }
    },
    []
  );

  const teardownNetworkBridges = useCallback(() => {
    if (peerRef.current) {
      peerRef.current.destroy();
      peerRef.current = null;
    }
    if (mqttRef.current) {
      mqttRef.current.close();
      mqttRef.current = null;
    }
    if (bcRef.current) {
      bcRef.current.close();
      bcRef.current = null;
    }
    simSocketsRef.current.clear();
    wssSocketsRef.current.clear();
    activeCodeRef.current = null;
    setPeerReadyCode(null);
    setWssReadyCode(null);
  }, []);

  const openBridgesForCode = useCallback(
    (code: string) => {
      if (activeCodeRef.current === code && (peerRef.current || mqttRef.current)) return;
      teardownNetworkBridges();
      activeCodeRef.current = code;
      setStatus('connecting');
      setPeerError(null);

      // 1) Local same-origin BroadcastChannel bridge (for Simulator)
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel(`nexora-room-${code}`);
        bcRef.current = bc;
        const rateBuckets = new Map<string, { count: number; windowStart: number }>();

        bc.onmessage = (ev) => {
          const data = ev.data as { clientId?: string; raw?: string; close?: boolean };
          if (!data?.clientId) return;
          let sock = simSocketsRef.current.get(data.clientId);
          if (data.close) {
            if (sock) {
              roomManagerRef.current?.handleSocketDisconnect(sock);
              simSocketsRef.current.delete(data.clientId);
            }
            return;
          }
          if (!sock) {
            sock = {
              readyState: 1,
              send: (raw: string) => {
                bc.postMessage({ targetClientId: data.clientId, raw });
              },
            };
            simSocketsRef.current.set(data.clientId, sock);
          }
          if (typeof data.raw === 'string') {
            const bucket = rateBuckets.get(data.clientId) ?? { count: 0, windowStart: Date.now() };
            rateBuckets.set(data.clientId, bucket);
            handleIncomingPacket(data.raw, sock, bucket);
          }
        };
      }

      // 2) Universal Secure WebSocket Relay (MQTT over WSS) — guarantees ANY mobile network/browser can join
      const wssRateBuckets = new Map<string, { count: number; windowStart: number }>();
      const mqtt = new MqttWssClient(
        `nx_host_${code}_${Math.random().toString(36).slice(2, 7)}`,
        (topic, payload) => {
          const prefix = `nexora/v2/${code}/c2h/`;
          if (!topic.startsWith(prefix)) return;
          const clientId = topic.slice(prefix.length);
          if (!clientId) return;

          if (payload === '__DISCONNECT__') {
            const sock = wssSocketsRef.current.get(clientId);
            if (sock) {
              sock.readyState = 3;
              roomManagerRef.current?.handleSocketDisconnect(sock);
              wssSocketsRef.current.delete(clientId);
            }
            return;
          }

          let sock = wssSocketsRef.current.get(clientId);
          if (!sock) {
            sock = {
              readyState: 1,
              send: (raw: string) => {
                mqtt.publish(`nexora/v2/${code}/h2c/${clientId}`, raw);
              },
            };
            wssSocketsRef.current.set(clientId, sock);
          }

          const bucket = wssRateBuckets.get(clientId) ?? { count: 0, windowStart: Date.now() };
          wssRateBuckets.set(clientId, bucket);
          handleIncomingPacket(payload, sock, bucket);
        },
        () => {
          setWssReadyCode(code);
          setStatus('connected');
        }
      );
      mqtt.subscribe(`nexora/v2/${code}/c2h/+`);
      mqttRef.current = mqtt;

      // 3) PeerJS WebRTC P2P bridge (with STUN + TURN on ports 80/443 for low-latency direct play)
      try {
        const peer = new Peer(`nexora-room-${code}`, {
          debug: 0,
          config: { iceServers: PEER_ICE_SERVERS },
        });
        peerRef.current = peer;

        peer.on('open', () => {
          setStatus('connected');
          setPeerReadyCode(code);
        });

        peer.on('connection', (conn: DataConnection) => {
          const rateBucket = { count: 0, windowStart: Date.now() };
          const connSocket: TransportSocket = {
            readyState: 1,
            send: (raw: string) => {
              if (conn.open) conn.send(raw);
            },
          };

          conn.on('data', (payload) => {
            const rawText = typeof payload === 'string' ? payload : JSON.stringify(payload);
            handleIncomingPacket(rawText, connSocket, rateBucket);
          });

          conn.on('close', () => {
            connSocket.readyState = 3;
            roomManagerRef.current?.handleSocketDisconnect(connSocket);
          });

          conn.on('error', () => {
            connSocket.readyState = 3;
            roomManagerRef.current?.handleSocketDisconnect(connSocket);
          });
        });

        peer.on('disconnected', () => {
          try {
            peer.reconnect();
          } catch {
            // WSS bridge stays active
          }
        });

        peer.on('error', (err) => {
          setPeerError(err.message || 'WebRTC signaling fallback active');
          setStatus('connected');
        });
      } catch {
        setStatus('connected');
      }
    },
    [handleIncomingPacket, teardownNetworkBridges]
  );

  useEffect(() => {
    const prune = window.setInterval(() => {
      roomManagerRef.current?.cleanupAbandonedRooms();
    }, 30_000);
    return () => {
      clearInterval(prune);
      teardownNetworkBridges();
    };
  }, [teardownNetworkBridges]);

  const send = useCallback(
    (msg: ClientToServerMessage) => {
      const rm = roomManagerRef.current!;
      const hs = hostSocketRef.current;

      switch (msg.type) {
        case 'host_create_room': {
          const room = rm.createRoom(msg.gameId, hs);
          if (room) {
            openBridgesForCode(room.code);
          }
          break;
        }
        case 'host_reattach':
          rm.reattachHost(msg.roomId, msg.hostToken, hs);
          break;
        case 'host_start_game':
          rm.startGame(hs);
          break;
        case 'host_toggle_pause':
          rm.togglePause(hs, msg.paused);
          break;
        case 'host_rematch':
          rm.rematch(hs);
          break;
        case 'host_change_game':
          rm.changeGame(hs, msg.gameId);
          break;
        case 'host_kick_player':
          rm.kickPlayer(hs, msg.playerId);
          break;
        case 'host_return_lobby':
          rm.returnToLobby(hs);
          break;
        case 'host_close_room': {
          const ctx = rm.getSocketContext(hs);
          if (ctx?.role === 'host') rm.closeRoom(ctx.roomId);
          teardownNetworkBridges();
          break;
        }
      }
    },
    [openBridgesForCode, teardownNetworkBridges]
  );

  return { status, peerReadyCode, wssReadyCode, peerError, send };
}
