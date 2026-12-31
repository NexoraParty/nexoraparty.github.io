import { useCallback, useEffect, useRef, useState } from 'react';
import Peer, { type DataConnection } from 'peerjs';
import { randomHex } from '../../shared/isomorphicRandom.js';
import type { ClientToServerMessage, ServerToClientMessage } from '../../shared/protocol.js';
import { MqttWssClient } from './mqttWssClient.js';
import { PEER_ICE_SERVERS } from './useHostTransport.js';

export type ControllerConnectionStatus = 'idle' | 'connecting' | 'connected' | 'reconnecting';
export type ControllerTransportMode = 'none' | 'bc' | 'peer' | 'wss';

export function useControllerTransport(onMessage: (msg: ServerToClientMessage) => void) {
  const [status, setStatus] = useState<ControllerConnectionStatus>('idle');
  const [transportMode, setTransportMode] = useState<ControllerTransportMode>('none');
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const peerRef = useRef<Peer | null>(null);
  const connRef = useRef<DataConnection | null>(null);
  const mqttRef = useRef<MqttWssClient | null>(null);
  const bcRef = useRef<BroadcastChannel | null>(null);
  const fallbackTimerRef = useRef<number | null>(null);
  const joinTimeoutRef = useRef<number | null>(null);

  const activeChannelModeRef = useRef<ControllerTransportMode>('none');
  const attemptIdRef = useRef<number>(0);
  const clientIdRef = useRef<string>(`mob_${randomHex(5)}`);
  const pendingQueueRef = useRef<string[]>([]);
  const targetCodeRef = useRef<string>('');

  const clearTimers = useCallback(() => {
    if (fallbackTimerRef.current !== null) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    if (joinTimeoutRef.current !== null) {
      clearTimeout(joinTimeoutRef.current);
      joinTimeoutRef.current = null;
    }
  }, []);

  const cleanup = useCallback(() => {
    clearTimers();
    if (connRef.current) {
      try {
        connRef.current.close();
      } catch {
        // ignore
      }
      connRef.current = null;
    }
    if (peerRef.current) {
      try {
        peerRef.current.destroy();
      } catch {
        // ignore
      }
      peerRef.current = null;
    }
    if (mqttRef.current) {
      mqttRef.current.publish(`nexora/v2/${targetCodeRef.current}/c2h/${clientIdRef.current}`, '__DISCONNECT__');
      mqttRef.current.close();
      mqttRef.current = null;
    }
    if (bcRef.current) {
      try {
        bcRef.current.postMessage({ clientId: clientIdRef.current, close: true });
        bcRef.current.close();
      } catch {
        // ignore
      }
      bcRef.current = null;
    }
    activeChannelModeRef.current = 'none';
    setTransportMode('none');
  }, [clearTimers]);

  const dispatchIncoming = useCallback((rawText: string) => {
    try {
      const msg = JSON.parse(rawText) as ServerToClientMessage;
      if (msg.type === 'pong') {
        setLatencyMs(Math.max(1, Math.round((Date.now() - msg.clientTime) / 2)));
      }
      if (msg.type === 'player_joined' || msg.type === 'error') {
        if (joinTimeoutRef.current !== null) {
          clearTimeout(joinTimeoutRef.current);
          joinTimeoutRef.current = null;
        }
      }
      onMessageRef.current(msg);
    } catch {
      // ignore
    }
  }, []);

  const flushQueue = useCallback((cleanCode: string) => {
    const mode = activeChannelModeRef.current;
    while (pendingQueueRef.current.length > 0) {
      const item = pendingQueueRef.current.shift()!;
      if (mode === 'bc' && bcRef.current) {
        bcRef.current.postMessage({ clientId: clientIdRef.current, raw: item });
      } else if (mode === 'peer' && connRef.current?.open) {
        connRef.current.send(item);
      } else if (mode === 'wss' && mqttRef.current?.isConnected) {
        mqttRef.current.publish(`nexora/v2/${cleanCode}/c2h/${clientIdRef.current}`, item);
      } else {
        pendingQueueRef.current.unshift(item);
        break;
      }
    }
  }, []);

  const startWssFallback = useCallback(
    (cleanCode: string, attemptId: number) => {
      if (attemptIdRef.current !== attemptId) return;
      if (activeChannelModeRef.current === 'peer' || activeChannelModeRef.current === 'bc') return;
      if (mqttRef.current) return;

      // Tear down stalled WebRTC attempt cleanly before taking over via WSS
      if (connRef.current) {
        try {
          connRef.current.close();
        } catch {
          // ignore
        }
        connRef.current = null;
      }
      if (peerRef.current) {
        try {
          peerRef.current.destroy();
        } catch {
          // ignore
        }
        peerRef.current = null;
      }

      const mqtt = new MqttWssClient(
        `nx_mob_${clientIdRef.current}_${attemptId}`,
        (topic, payload) => {
          if (attemptIdRef.current !== attemptId) return;
          const expectedTopic = `nexora/v2/${cleanCode}/h2c/${clientIdRef.current}`;
          if (topic === expectedTopic) {
            dispatchIncoming(payload);
          }
        },
        () => {
          if (attemptIdRef.current !== attemptId) return;
          activeChannelModeRef.current = 'wss';
          setTransportMode('wss');
          setStatus('connected');
          flushQueue(cleanCode);

          // If host doesn't answer within 6s on WSS, the room code truly doesn't exist or host closed
          joinTimeoutRef.current = window.setTimeout(() => {
            if (attemptIdRef.current !== attemptId) return;
            onMessageRef.current({
              type: 'error',
              code: 'ROOM_NOT_FOUND',
              message: 'No se encontró la sala con ese código. Verifica que esté abierta en la pantalla principal.',
            });
            setStatus('idle');
          }, 6000);
        },
        () => {
          if (attemptIdRef.current !== attemptId) return;
          onMessageRef.current({
            type: 'error',
            code: 'NETWORK_UNREACHABLE',
            message: 'No se pudo conectar desde esta red. Revisa tu conexión a Internet e intenta de nuevo.',
          });
          setStatus('idle');
        }
      );

      mqtt.subscribe(`nexora/v2/${cleanCode}/h2c/${clientIdRef.current}`);
      mqttRef.current = mqtt;
    },
    [dispatchIncoming, flushQueue]
  );

  const connectToRoom = useCallback(
    (code: string, initialPayload?: ClientToServerMessage) => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return;

      const isSimulatorIframe =
        typeof window !== 'undefined' &&
        window.parent !== window &&
        typeof BroadcastChannel !== 'undefined';

      const isFreshJoin = initialPayload?.type === 'player_join' || initialPayload?.type === 'player_reconnect';
      if (isFreshJoin) {
        pendingQueueRef.current = [JSON.stringify(initialPayload)];
      } else if (initialPayload) {
        pendingQueueRef.current.push(JSON.stringify(initialPayload));
      }

      if (
        targetCodeRef.current === cleanCode &&
        activeChannelModeRef.current !== 'none' &&
        (activeChannelModeRef.current === 'bc' ||
          (activeChannelModeRef.current === 'peer' && connRef.current?.open) ||
          (activeChannelModeRef.current === 'wss' && mqttRef.current?.isConnected))
      ) {
        flushQueue(cleanCode);
        return;
      }

      cleanup();
      attemptIdRef.current += 1;
      const attemptId = attemptIdRef.current;
      targetCodeRef.current = cleanCode;
      setStatus('connecting');

      // 1) Simulator iframe uses instant BroadcastChannel
      if (isSimulatorIframe) {
        const bc = new BroadcastChannel(`nexora-room-${cleanCode}`);
        bcRef.current = bc;
        activeChannelModeRef.current = 'bc';
        setTransportMode('bc');
        setStatus('connected');

        bc.onmessage = (ev) => {
          const data = ev.data as { targetClientId?: string; raw?: string };
          if (data?.targetClientId === clientIdRef.current && typeof data.raw === 'string') {
            dispatchIncoming(data.raw);
          }
        };

        flushQueue(cleanCode);
        return;
      }

      // 2) Race PeerJS WebRTC (with STUN + TURN) and auto-fallback to Secure WSS in 2.6s
      fallbackTimerRef.current = window.setTimeout(() => {
        startWssFallback(cleanCode, attemptId);
      }, 2600);

      try {
        const peer = new Peer({
          debug: 0,
          config: { iceServers: PEER_ICE_SERVERS },
        });
        peerRef.current = peer;

        peer.on('open', () => {
          if (attemptIdRef.current !== attemptId || activeChannelModeRef.current === 'wss') return;
          const conn = peer.connect(`nexora-room-${cleanCode}`, {
            reliable: true,
            serialization: 'json',
          });
          connRef.current = conn;

          conn.on('open', () => {
            if (attemptIdRef.current !== attemptId || activeChannelModeRef.current === 'wss') return;
            clearTimers();
            activeChannelModeRef.current = 'peer';
            setTransportMode('peer');
            setStatus('connected');
            flushQueue(cleanCode);
          });

          conn.on('data', (payload) => {
            if (attemptIdRef.current !== attemptId) return;
            const rawText = typeof payload === 'string' ? payload : JSON.stringify(payload);
            dispatchIncoming(rawText);
          });

          conn.on('close', () => {
            if (attemptIdRef.current !== attemptId) return;
            if (activeChannelModeRef.current === 'peer') {
              activeChannelModeRef.current = 'none';
              setStatus('reconnecting');
            }
          });

          conn.on('error', () => {
            if (attemptIdRef.current !== attemptId) return;
            startWssFallback(cleanCode, attemptId);
          });
        });

        peer.on('error', () => {
          if (attemptIdRef.current !== attemptId) return;
          startWssFallback(cleanCode, attemptId);
        });
      } catch {
        startWssFallback(cleanCode, attemptId);
      }
    },
    [cleanup, clearTimers, dispatchIncoming, flushQueue, startWssFallback]
  );

  useEffect(() => {
    const pingTimer = window.setInterval(() => {
      const pingRaw = JSON.stringify({ type: 'ping', clientTime: Date.now() });
      const mode = activeChannelModeRef.current;
      if (mode === 'bc' && bcRef.current) {
        bcRef.current.postMessage({ clientId: clientIdRef.current, raw: pingRaw });
      } else if (mode === 'peer' && connRef.current?.open) {
        connRef.current.send(pingRaw);
      } else if (mode === 'wss' && mqttRef.current?.isConnected && targetCodeRef.current) {
        mqttRef.current.publish(`nexora/v2/${targetCodeRef.current}/c2h/${clientIdRef.current}`, pingRaw);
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
      const mode = activeChannelModeRef.current;
      if (mode === 'bc' && bcRef.current) {
        bcRef.current.postMessage({ clientId: clientIdRef.current, raw });
      } else if (mode === 'peer' && connRef.current?.open) {
        connRef.current.send(raw);
      } else if (mode === 'wss' && mqttRef.current?.isConnected && targetCodeRef.current) {
        mqttRef.current.publish(`nexora/v2/${targetCodeRef.current}/c2h/${clientIdRef.current}`, raw);
      } else {
        pendingQueueRef.current.push(raw);
        if (pendingQueueRef.current.length > 20) pendingQueueRef.current.shift();
      }
    },
    [connectToRoom]
  );

  return { status, transportMode, latencyMs, send };
}
