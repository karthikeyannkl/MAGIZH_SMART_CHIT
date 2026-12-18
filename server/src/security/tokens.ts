import { createHash, randomBytes } from 'node:crypto';

export function generateOpaqueToken(byteLength = 32): string {
  return randomBytes(byteLength).toString('hex');
}

export function hashOpaqueToken(rawToken: string): string {
  return createHash('sha256').update(rawToken).digest('hex');
}

export function generateRecordId(prefix: string): string {
  return `${prefix}_${randomBytes(8).toString('hex')}`;
}
