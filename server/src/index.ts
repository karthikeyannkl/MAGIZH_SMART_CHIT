import { createApp } from './app.js';
import { loadEnv } from './config/env.js';
import { disconnectPrisma } from './db/prisma.js';

const env = loadEnv();
const { app, prisma } = createApp(env);

const server = app.listen(env.PORT, () => {
  console.log(
    `[MAGIZH SMART CHIT API] Listening on port ${env.PORT} (${env.APP_BASE_PATH}/api/v1/health | env=${env.NODE_ENV} | db=${prisma ? 'postgresql' : 'local'})`,
  );
});

async function shutdown(signal: string) {
  console.log(`[MAGIZH SMART CHIT API] Received ${signal}, shutting down cleanly...`);
  server.close(async () => {
    if (prisma) {
      await disconnectPrisma(prisma);
    }
    process.exit(0);
  });
}

process.on('SIGTERM', () => void shutdown('SIGTERM'));
process.on('SIGINT', () => void shutdown('SIGINT'));
