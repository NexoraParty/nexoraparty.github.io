import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientToServerMessage, ServerToClientMessage } from '../../shared/protocol.js';

export type ConnectionStatus = 'connecting' | 'connected' | 'reconnecting';

export function getWebSocketUrl(): string {
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export function useNexoraSocket(onMessage: (msg: ServerToClientMessage) => void) {
  const [status, setStatus] = useState<ConnectionStatus>('connecting');
  const [latencyMs, setLatencyMs] = useState<number>(0);
  const wsRef = useRef<WebSocket | null>(null);
  const queueRef = useRef<string[]>([]);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    let closedByUser = false;
    let reconnectTimer: number | null = null;
    let pingTimer: number | null = null;

    const connect = () => {
      const ws = new WebSocket(getWebSocketUrl());
      wsRef.current = ws;

      ws.addEventListener('open', () => {
        setStatus('connected');
        while (queueRef.current.length > 0 && ws.readyState === WebSocket.OPEN) {
          const item = queueRef.current.shift();
          if (item) ws.send(item);
        }
      });

      ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(String(event.data)) as ServerToClientMessage;
          if (msg.type === 'pong') {
            setLatencyMs(Math.max(1, Math.round((Date.now() - msg.clientTime) / 2)));
          }
          onMessageRef.current(msg);
        } catch {
          // ignore malformed packet
        }
      });

      ws.addEventListener('close', () => {
        if (closedByUser) return;
        setStatus('reconnecting');
        reconnectTimer = window.setTimeout(connect, 1400);
      });

      ws.addEventListener('error', () => {
        // close event will handle reconnect
      });
    };

    connect();
    pingTimer = window.setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'ping', clientTime: Date.now() }));
      }
    }, 3500);

    return () => {
      closedByUser = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (pingTimer) clearInterval(pingTimer);
      wsRef.current?.close();
    };
  }, []);

  const send = useCallback((msg: ClientToServerMessage) => {
    const raw = JSON.stringify(msg);
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(raw);
    } else {
      queueRef.current.push(raw);
      if (queueRef.current.length > 20) queueRef.current.shift();
    }
  }, []);

  return { status, latencyMs, send };
}
