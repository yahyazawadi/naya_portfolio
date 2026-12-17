const SESSION_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours

function toHex(buffer: ArrayBuffer): string {
  return Array.from(new Uint8Array(buffer))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  const enc = new TextEncoder();
  return crypto.subtle.importKey(
    'raw',
    enc.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
}

async function signPayload(payload: string, secret: string): Promise<string> {
  const key = await importHmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return toHex(sig);
}

export async function createAdminToken(secret: string): Promise<string> {
  const issuedAt = Date.now().toString();
  const payload = `admin.${issuedAt}`;
  const sig = await signPayload(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifyAdminToken(
  token: string | undefined,
  secret: string | undefined
): Promise<boolean> {
  if (!token || !secret) return false;
  const parts = token.split('.');
  if (parts.length !== 3) return false;
  const [role, issuedAtStr, sig] = parts;
  if (role !== 'admin' || !issuedAtStr || !sig) return false;

  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt)) return false;
  const age = Date.now() - issuedAt;
  if (age < 0 || age > SESSION_TTL_MS) return false;

  const expectedSig = await signPayload(`${role}.${issuedAtStr}`, secret);
  return timingSafeEqualHex(sig, expectedSig);
}

