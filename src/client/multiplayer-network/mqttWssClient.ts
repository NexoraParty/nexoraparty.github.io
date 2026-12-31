/**
 * Lightweight browser-native MQTT 3.1.1 over Secure WebSocket (WSS) client.
 * Zero Node polyfills; works in all mobile & desktop browsers on GitHub Pages.
 */

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

export function encodeRemainingLength(len: number): number[] {
  const bytes: number[] = [];
  let x = len;
  do {
    let digit = x % 128;
    x = Math.floor(x / 128);
    if (x > 0) digit |= 0x80;
    bytes.push(digit);
  } while (x > 0);
  return bytes;
}

export function encodeMqttString(str: string): Uint8Array {
  const utf8 = textEncoder.encode(str);
  const out = new Uint8Array(2 + utf8.length);
  out[0] = (utf8.length >> 8) & 0xff;
  out[1] = utf8.length & 0xff;
  out.set(utf8, 2);
  return out;
}

export function buildConnectPacket(clientId: string, keepAliveSec = 25): Uint8Array {
  const protoHeader = new Uint8Array([0x00, 0x04, 0x4d, 0x51, 0x54, 0x54, 0x04, 0x02, 0x00, keepAliveSec]);
  const clientIdBytes = encodeMqttString(clientId);
  const remLen = protoHeader.length + clientIdBytes.length;
  const remBytes = encodeRemainingLength(remLen);
  const pkt = new Uint8Array(1 + remBytes.length + remLen);
  pkt[0] = 0x10;
  pkt.set(remBytes, 1);
  pkt.set(protoHeader, 1 + remBytes.length);
  pkt.set(clientIdBytes, 1 + remBytes.length + protoHeader.length);
  return pkt;
}

export function buildSubscribePacket(packetId: number, topic: string): Uint8Array {
  const topicBytes = encodeMqttString(topic);
  const remLen = 2 + topicBytes.length + 1;
  const remBytes = encodeRemainingLength(remLen);
  const pkt = new Uint8Array(1 + remBytes.length + remLen);
  let pos = 0;
  pkt[pos++] = 0x82;
  pkt.set(remBytes, pos);
  pos += remBytes.length;
  pkt[pos++] = (packetId >> 8) & 0xff;
  pkt[pos++] = packetId & 0xff;
  pkt.set(topicBytes, pos);
  pos += topicBytes.length;
  pkt[pos] = 0x00;
  return pkt;
}

export function buildPublishPacket(topic: string, payload: string): Uint8Array {
  const topicBytes = encodeMqttString(topic);
  const payloadBytes = textEncoder.encode(payload);
  const remLen = topicBytes.length + payloadBytes.length;
  const remBytes = encodeRemainingLength(remLen);
  const pkt = new Uint8Array(1 + remBytes.length + remLen);
  let pos = 0;
  pkt[pos++] = 0x30; // QoS 0
  pkt.set(remBytes, pos);
  pos += remBytes.length;
  pkt.set(topicBytes, pos);
  pos += topicBytes.length;
  pkt.set(payloadBytes, pos);
  return pkt;
}

export interface ParsedMqttPublish {
  type: 'publish';
  topic: string;
  payload: string;
}

export type ParsedMqttPacket =
  | { type: 'connack'; returnCode: number }
  | { type: 'suback' }
  | { type: 'pingresp' }
  | ParsedMqttPublish
  | { type: 'other'; packetType: number };

export function consumeMqttPackets(
  buffer: Uint8Array
): { packets: ParsedMqttPacket[]; remaining: Uint8Array } {
  const packets: ParsedMqttPacket[] = [];
  let offset = 0;

  while (offset + 2 <= buffer.length) {
    const header = buffer[offset];
    let multiplier = 1;
    let remLen = 0;
    let lenBytes = 0;
    let completeHeader = false;

    for (let i = 1; i <= 4; i += 1) {
      if (offset + i >= buffer.length) break;
      const encoded = buffer[offset + i];
      remLen += (encoded & 127) * multiplier;
      multiplier *= 128;
      lenBytes = i;
      if ((encoded & 128) === 0) {
        completeHeader = true;
        break;
      }
    }

    if (!completeHeader) break;
    const totalLen = 1 + lenBytes + remLen;
    if (offset + totalLen > buffer.length) break;

    const bodyStart = offset + 1 + lenBytes;
    const bodyEnd = bodyStart + remLen;
    const pktType = header >> 4;

    if (pktType === 2 && remLen >= 2) {
      packets.push({ type: 'connack', returnCode: buffer[bodyStart + 1] });
    } else if (pktType === 9) {
      packets.push({ type: 'suback' });
    } else if (pktType === 13) {
      packets.push({ type: 'pingresp' });
    } else if (pktType === 3 && remLen >= 2) {
      const qos = (header & 0x06) >> 1;
      const topicLen = (buffer[bodyStart] << 8) | buffer[bodyStart + 1];
      let cursor = bodyStart + 2;
      const topic = textDecoder.decode(buffer.subarray(cursor, cursor + topicLen));
      cursor += topicLen;
      if (qos > 0) cursor += 2;
      const payload = textDecoder.decode(buffer.subarray(cursor, bodyEnd));
      packets.push({ type: 'publish', topic, payload });
    } else {
      packets.push({ type: 'other', packetType: pktType });
    }

    offset += totalLen;
  }

  return {
    packets,
    remaining: offset === 0 ? buffer : buffer.slice(offset),
  };
}

export const PUBLIC_WSS_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
];

export class MqttWssClient {
  private ws: WebSocket | null = null;
  private rxBuf: Uint8Array = new Uint8Array(0);
  private pingTimer: number | null = null;
  private closed = false;
  private connected = false;
  private packetId = 1;
  private brokerIdx = 0;
  private pendingPublishes: Array<{ topic: string; payload: string }> = [];
  private subscriptions = new Set<string>();

  constructor(
    private readonly clientId: string,
    private readonly onMessage: (topic: string, payload: string) => void,
    private readonly onReady?: (brokerUrl: string) => void,
    private readonly onFailure?: () => void
  ) {
    this.connectNextBroker();
  }

  get isConnected(): boolean {
    return this.connected;
  }

  subscribe(topic: string): void {
    this.subscriptions.add(topic);
    if (this.connected && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(buildSubscribePacket(this.packetId++, topic));
    }
  }

  publish(topic: string, payload: string): void {
    if (this.connected && this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(buildPublishPacket(topic, payload));
    } else {
      this.pendingPublishes.push({ topic, payload });
      if (this.pendingPublishes.length > 30) this.pendingPublishes.shift();
    }
  }

  close(): void {
    this.closed = true;
    this.connected = false;
    if (this.pingTimer !== null) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
    if (this.ws) {
      try {
        if (this.ws.readyState === WebSocket.OPEN) {
          this.ws.send(new Uint8Array([0xe0, 0x00]));
        }
        this.ws.close();
      } catch {
        // ignore
      }
      this.ws = null;
    }
  }

  private connectNextBroker(): void {
    if (this.closed) return;
    if (this.brokerIdx >= PUBLIC_WSS_BROKERS.length) {
      this.onFailure?.();
      return;
    }
    const url = PUBLIC_WSS_BROKERS[this.brokerIdx++];
    this.rxBuf = new Uint8Array(0);

    let ws: WebSocket;
    try {
      ws = new WebSocket(url, 'mqtt');
    } catch {
      this.connectNextBroker();
      return;
    }

    ws.binaryType = 'arraybuffer';
    this.ws = ws;

    const connectGuard = window.setTimeout(() => {
      if (!this.connected && !this.closed && this.ws === ws) {
        try {
          ws.close();
        } catch {
          // ignore
        }
      }
    }, 4500);

    ws.onopen = () => {
      if (this.closed || this.ws !== ws) return;
      ws.send(buildConnectPacket(this.clientId, 25));
    };

    ws.onmessage = (ev) => {
      if (this.closed || this.ws !== ws) return;
      const chunk = ev.data instanceof ArrayBuffer ? new Uint8Array(ev.data) : new Uint8Array(0);
      if (chunk.length === 0) return;

      const merged = new Uint8Array(this.rxBuf.length + chunk.length);
      merged.set(this.rxBuf, 0);
      merged.set(chunk, this.rxBuf.length);
      const { packets, remaining } = consumeMqttPackets(merged);
      this.rxBuf = remaining;

      for (const pkt of packets) {
        if (pkt.type === 'connack') {
          clearTimeout(connectGuard);
          if (pkt.returnCode === 0) {
            this.connected = true;
            for (const sub of this.subscriptions) {
              ws.send(buildSubscribePacket(this.packetId++, sub));
            }
            while (this.pendingPublishes.length > 0) {
              const item = this.pendingPublishes.shift()!;
              ws.send(buildPublishPacket(item.topic, item.payload));
            }
            this.pingTimer = window.setInterval(() => {
              if (ws.readyState === WebSocket.OPEN) {
                ws.send(new Uint8Array([0xc0, 0x00]));
              }
            }, 18_000);
            this.onReady?.(url);
          } else {
            ws.close();
          }
        } else if (pkt.type === 'publish') {
          this.onMessage(pkt.topic, pkt.payload);
        }
      }
    };

    ws.onerror = () => {
      // onclose handles fallback
    };

    ws.onclose = () => {
      clearTimeout(connectGuard);
      if (this.pingTimer !== null) {
        clearInterval(this.pingTimer);
        this.pingTimer = null;
      }
      const wasConnected = this.connected;
      this.connected = false;
      if (!this.closed && !wasConnected) {
        this.connectNextBroker();
      }
    };
  }
}
