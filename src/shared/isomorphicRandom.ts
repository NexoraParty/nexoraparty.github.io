export interface TransportSocket {
  readyState: number;
  send(data: string): void;
}

export function getRandomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  globalThis.crypto.getRandomValues(arr);
  return arr;
}

export function randomHex(byteLength: number): string {
  const bytes = getRandomBytes(byteLength);
  let out = '';
  for (let i = 0; i < bytes.length; i += 1) {
    out += bytes[i].toString(16).padStart(2, '0');
  }
  return out;
}
