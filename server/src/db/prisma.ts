import { PrismaClient } from '@prisma/client';

let sharedClient: PrismaClient | null = null;

/**
 * Singleton PostgreSQL PrismaClient factory.
 * Consumes DATABASE_URL from the environment without logging credentials.
 */
export function getPrismaClient(databaseUrl?: string): PrismaClient {
  if (databaseUrl) {
    return new PrismaClient({
      datasources: { db: { url: databaseUrl } },
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }
  if (!sharedClient) {
    sharedClient = new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
    });
  }
  return sharedClient;
}

export async function checkDatabaseHealth(prisma: PrismaClient): Promise<boolean> {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return true;
  } catch {
    return false;
  }
}

export async function disconnectPrisma(prisma?: PrismaClient): Promise<void> {
  if (prisma) {
    await prisma.$disconnect();
    return;
  }
  if (sharedClient) {
    await sharedClient.$disconnect();
    sharedClient = null;
  }
}

export function paiseToBigInt(paise: number): bigint {
  if (!Number.isInteger(paise)) {
    throw new Error(`Expected integer paise amount, received ${paise}`);
  }
  return BigInt(paise);
}

export function bigIntToSafePaise(value: bigint): number {
  const num = Number(value);
  if (!Number.isSafeInteger(num)) {
    throw new Error(`Paise BigInt value exceeds Number.MAX_SAFE_INTEGER: ${value.toString()}`);
  }
  return num;
}
