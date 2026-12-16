import { randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

export interface ValidatedProofFile {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf';
  extension: 'png' | 'jpg' | 'webp' | 'pdf';
}

export const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB

/**
 * Inspects file magic bytes directly (never trusts client-provided Content-Type or filename).
 */
export function detectAllowedProofMagicBytes(buffer: Buffer): ValidatedProofFile | null {
  if (buffer.length < 12) return null;

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { mimeType: 'image/png', extension: 'png' };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mimeType: 'image/jpeg', extension: 'jpg' };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { mimeType: 'image/webp', extension: 'webp' };
  }

  // PDF: %PDF-
  if (
    buffer[0] === 0x25 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x44 &&
    buffer[3] === 0x46 &&
    buffer[4] === 0x2d
  ) {
    return { mimeType: 'application/pdf', extension: 'pdf' };
  }

  return null;
}

/**
 * Private Payment Proof Storage Adapter.
 * Stores files strictly outside any public web root (`server/private_uploads/` in dev,
 * or pure in-memory map in automated tests). Accessible ONLY through authenticated API endpoints.
 */
export class ProofStorage {
  private readonly persist: boolean;
  private readonly baseDir: string;
  private readonly memStore = new Map<string, Buffer>();

  constructor(options: { persist?: boolean; baseDir?: string } = {}) {
    this.persist = options.persist ?? true;
    this.baseDir = options.baseDir ?? resolve(process.cwd(), 'private_uploads');
  }

  public saveProof(buffer: Buffer, extension: ValidatedProofFile['extension']): string {
    const key = `proof_${randomBytes(16).toString('hex')}.${extension}`;
    if (!this.persist) {
      this.memStore.set(key, Buffer.from(buffer));
      return key;
    }
    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true });
    }
    const safeName = basename(key);
    writeFileSync(join(this.baseDir, safeName), buffer);
    return safeName;
  }

  public readProof(storageKey: string): Buffer | null {
    const safeName = basename(storageKey);
    if (!safeName || safeName !== storageKey || safeName.includes('..')) {
      return null;
    }
    if (!this.persist) {
      return this.memStore.get(safeName) ?? null;
    }
    const fullPath = join(this.baseDir, safeName);
    if (!existsSync(fullPath)) return null;
    return readFileSync(fullPath);
  }
}
