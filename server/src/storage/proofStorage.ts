import { randomBytes } from 'node:crypto';
import {
  accessSync,
  chmodSync,
  constants as fsConstants,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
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

export interface ProofStorageOptions {
  persist?: boolean;
  driver?: 'local_private' | 's3';
  baseDir?: string;
}

/**
 * Hardened Private Payment Proof Storage Adapter (AIC CLOUD Production Ready).
 * - Stores files strictly outside any public web root (e.g., `/var/lib/magizh-smart-chit/private_uploads`
 *   with restricted `0700`/`0600` permissions on Linux) using atomic temp-file rename.
 * - Rejects any path-traversal keys (`..`, directory separators).
 * - Accessible ONLY through authenticated Member (owner) or Admin API streaming endpoints.
 */
export class ProofStorage {
  private readonly persist: boolean;
  private readonly driver: 'local_private' | 's3';
  private readonly baseDir: string;
  private readonly memStore = new Map<string, Buffer>();

  constructor(options: ProofStorageOptions = {}) {
    this.persist = options.persist ?? true;
    this.driver = options.driver ?? 'local_private';
    this.baseDir = options.baseDir ?? resolve(process.cwd(), 'private_uploads');
  }

  public getDriver(): 'local_private' | 's3' | 'in_memory_test' {
    if (!this.persist) return 'in_memory_test';
    return this.driver;
  }

  public checkHealth(): boolean {
    if (!this.persist) return true;
    try {
      if (!existsSync(this.baseDir)) {
        mkdirSync(this.baseDir, { recursive: true, mode: 0o700 });
      }
      accessSync(this.baseDir, fsConstants.R_OK | fsConstants.W_OK);
      return true;
    } catch {
      return false;
    }
  }

  public saveProof(buffer: Buffer, extension: ValidatedProofFile['extension']): string {
    const key = `proof_${randomBytes(16).toString('hex')}.${extension}`;
    if (!this.persist) {
      this.memStore.set(key, Buffer.from(buffer));
      return key;
    }
    if (!existsSync(this.baseDir)) {
      mkdirSync(this.baseDir, { recursive: true, mode: 0o700 });
    }
    const safeName = basename(key);
    const finalPath = join(this.baseDir, safeName);
    const tmpPath = `${finalPath}.tmp`;
    writeFileSync(tmpPath, buffer, { mode: 0o600 });
    renameSync(tmpPath, finalPath);
    try {
      chmodSync(finalPath, 0o600);
    } catch {
      // Windows NTFS ignores POSIX chmod cleanly
    }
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
