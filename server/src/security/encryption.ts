import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';

const ALGO = 'aes-256-gcm';
const IV_BYTES = 12;
const PREFIX = 'enc:v1:';

function deriveKey32(rawKey?: string): Buffer {
  const material = rawKey && rawKey.trim().length > 0 ? rawKey.trim() : 'dev-test-only-magizh-chit-ephemeral-key';
  if (/^[0-9a-fA-F]{64}$/.test(material)) {
    return Buffer.from(material, 'hex');
  }
  return createHash('sha256').update(material, 'utf8').digest();
}

/**
 * Encrypts sensitive PII/financial fields (e.g., bank account numbers) at rest using AES-256-GCM.
 * Format: enc:v1:<iv_hex>:<tag_hex>:<ciphertext_hex>
 */
export function encryptSensitiveField(plainText: string, encryptionKey?: string): string {
  const key = deriveKey32(encryptionKey);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts AES-256-GCM encrypted fields. Returns null if ciphertext is corrupted or tampered.
 */
export function decryptSensitiveField(storedValue: string, encryptionKey?: string): string | null {
  if (!storedValue.startsWith(PREFIX)) {
    return storedValue;
  }
  try {
    const parts = storedValue.slice(PREFIX.length).split(':');
    if (parts.length !== 3) return null;
    const [ivHex, tagHex, cipherHex] = parts;
    const key = deriveKey32(encryptionKey);
    const decipher = createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
    const decrypted = Buffer.concat([
      decipher.update(Buffer.from(cipherHex, 'hex')),
      decipher.final(),
    ]);
    return decrypted.toString('utf8');
  } catch {
    return null;
  }
}

export function maskAccountNumber(accountNumber: string): string {
  const trimmed = accountNumber.trim();
  const visible = trimmed.slice(-4);
  return `${'X'.repeat(Math.max(4, trimmed.length - 4))}${visible}`;
}
