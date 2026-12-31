import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import { randomHex } from '../../shared/isomorphicRandom.js';
import type { ClientToServerMessage, ServerToClientMessage } from '../../shared/protocol.js';

export type ControllerConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';

const PEER_ICE_SERVERS = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

export function useControllerTransport(onMessage: (msg: ServerToClientMessage) => void) {
  const [status, setStatus] = useState<ControllerConnectionStatus>('idle');
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const activeChannelModeRef = useRef<'none' | 'bc' | 'peer'>('none');
  const clientIdRef = useRef<string>(`sim_${randomHex(5)}`);
  const pendingQueueRef = useRef<string[]>([]);
  const targetCodeRef = useRef<string>('');

  const cleanup = useCallback(() => {
    if (connRef.current) {
      connRef.current.close();
      connRef.current = null;
    }
    if (peerRef.current) {
      peerRef.current.destroy();
      peerRef.current = null;
    }
    if (bcRef.current) {
      bcRef.current.postMessage({ clientId: clientIdRef.current, close: true });
      bcRef.current.close();
      bcRef.current = null;
    }
    activeChannelModeRef.current = 'none';
  }, []);

  const dispatchIncoming = useCallback((rawText: string) => {
    try {
      const msg = JSON.parse(rawText) as ServerToClientMessage;
      if (msg.type === 'pong') {
        setLatencyMs(Math.max(1, Math.round((Date.now() - msg.clientTime) / 2)));
      }
      onMessageRef.current(msg);
    } catch {
      // ignore
    }
  }, []);

  const connectToRoom = useCallback(
    (code: string, initialPayload?: ClientToServerMessage) => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return;

      const isSimulatorIframe =
        typeof window !== 'undefined' &&
        window.parent !== window &&
        typeof BroadcastChannel !== 'undefined';

      if (initialPayload) {
        pendingQueueRef.current.push(JSON.stringify(initialPayload));
      }

      if (targetCodeRef.current === cleanCode && activeChannelModeRef.current !== 'none') {
        while (pendingQueueRef.current.length > 0) {
          const item = pendingQueueRef.current.shift()!;
          if (activeChannelModeRef.current === 'bc' && bcRef.current) {
            bcRef.current.postMessage({ clientId: clientIdRef.current, raw: item });
          } else if (activeChannelModeRef.current === 'peer' && connRef.current?.open) {
            connRef.current.send(item);
          }
        }
        return;
      }

      cleanup();
      targetCodeRef.current = cleanCode;
      setStatus('connecting');

      // Simulator iframe uses instant zero-config BroadcastChannel to parent host
      if (isSimulatorIframe) {
        const bc = new BroadcastChannel(`nexora-room-${cleanCode}`);
        bcRef.current = bc;
        activeChannelModeRef.current = 'bc';
        setStatus('connected');

        bc.onmessage = (ev) => {
          const data = ev.data as { targetClientId?: string; raw?: string };
          if (data?.targetClientId === clientIdRef.current && typeof data.raw === 'string') {
            dispatchIncoming(data.raw);
          }
        };

        while (pendingQueueRef.current.length > 0) {
          const item = pendingQueueRef.current.shift()!;
          bc.postMessage({ clientId: clientIdRef.current, raw: item });
        }
        return;
      }

      // Real smartphones / external browsers connect over WebRTC P2P via PeerJS
      const peer = new Peer({
        debug: 0,
        config: { iceServers: PEER_ICE_SERVERS },
      });
      peerRef.current = peer;

      peer.on('open', () => {
        const conn = peer.connect(`nexora-room-${cleanCode}`, { reliable: true });
        connRef.current = conn;

        conn.on('open', () => {
          activeChannelModeRef.current = 'peer';
          setStatus('connected');
          while (pendingQueueRef.current.length > 0 && conn.open) {
            conn.send(pendingQueueRef.current.shift()!);
          }
        });

        conn.on('data', (payload) => {
          const rawText = typeof payload === 'string' ? payload : JSON.stringify(payload);
          dispatchIncoming(rawText);
        });

        conn.on('close', () => {
          setStatus('reconnecting');
        });

        conn.on('error', () => {
          onMessageRef.current({
            type: 'error',
            code: 'PEER_CONN_ERROR',
            message: 'No se pudo conectar con la sala. Verifica el código o la red.',
          });
          setStatus('reconnecting');
        });
      });

      peer.on('error', (err) => {
        const msg =
          err.type === 'peer-unavailable'
            ? 'Código de sala inválido o sala cerrada.'
            : 'Error de conexión WebRTC con la sala.';
        onMessageRef.current({ type: 'error', code: 'ROOM_NOT_FOUND', message: msg });
        setStatus('idle');
      });
    },
    [cleanup, dispatchIncoming]
  );

  useEffect(() => {
    const pingTimer = window.setInterval(() => {
      const pingRaw = JSON.stringify({ type: 'ping', clientTime: Date.now() });
      if (activeChannelModeRef.current === 'bc' && bcRef.current) {
        bcRef.current.postMessage({ clientId: clientIdRef.current, raw: pingRaw });
      } else if (activeChannelModeRef.current === 'peer' && connRef.current?.open) {
        connRef.current.send(pingRaw);
      }
    }, 3500);

    return () => {
      clearInterval(pingTimer);
      cleanup();
    };
  }, [cleanup]);

  const send = useCallback(
    (msg: ClientToServerMessage) => {
      if (msg.type === 'player_join' || msg.type === 'player_reconnect') {
        connectToRoom(msg.code, msg);
        return;
      }
      const raw = JSON.stringify(msg);
      if (activeChannelModeRef.current === 'bc' && bcRef.current) {
        bcRef.current.postMessage({ clientId: clientIdRef.current, raw });
      } else if (activeChannelModeRef.current === 'peer' && connRef.current?.open) {
        connRef.current.send(raw);
      } else {
        pendingQueueRef.current.push(raw);
        if (pendingQueueRef.current.length > 20) pendingQueueRef.current.shift();
      }
    },
    [connectToRoom]
  );

  return { status, latencyMs, send };
}
