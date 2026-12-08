const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O/1/I/L

/** Cryptographically random ID. */
export function randomId(len = 20): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = crypto.getRandomValues(new Uint8Array(len));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

/** 10-character invite code (~49 bits), unambiguous characters. */
export function inviteCode(): string {
  const out: string[] = [];
  while (out.length < 10) {
    const [b] = crypto.getRandomValues(new Uint8Array(1));
    if (b < 248) out.push(ALPHABET[b % 31]); // 248 = 31*8, avoids modulo bias
  }
  return out.join('');
}

export function normalizeCode(input: string): string {
  return input.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function prettyCode(code: string): string {
  return `${code.slice(0, 5)}-${code.slice(5)}`;
}
