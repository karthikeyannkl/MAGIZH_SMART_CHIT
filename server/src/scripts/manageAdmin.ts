import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { disconnectPrisma, getPrismaClient } from '../db/prisma.js';
import {
  bootstrapInitialAdminPrisma,
  resetAdminPasswordPrisma,
  revokeAllAdminSessionsPrisma,
} from '../db/adminManagement.js';

/**
 * Prompts for input from stdin. When `masked` is true, typed characters are hidden
 * so secrets are never echoed to terminal output or shell history.
 */
async function promptInput(question: string, masked = false): Promise<string> {
  if (!masked || !process.stdin.isTTY) {
    const rl = createInterface({ input: process.stdin, output: process.stdout });
    return new Promise((resolve) => {
      rl.question(question, (answer) => {
        rl.close();
        resolve(answer.trim());
      });
    });
  }

  return new Promise((resolve) => {
    process.stdout.write(question);
    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    let value = '';
    const onData = (ch: string) => {
      if (ch === '\r' || ch === '\n' || ch === '\u0004') {
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('data', onData);
        process.stdout.write('\n');
        resolve(value);
      } else if (ch === '\u0003') {
        stdin.setRawMode(false);
        process.stdout.write('\nAborted.\n');
        process.exit(1);
      } else if (ch === '\u007f' || ch === '\b') {
        if (value.length > 0) {
          value = value.slice(0, -1);
          process.stdout.write('\b \b');
        }
      } else {
        value += ch;
        process.stdout.write('*');
      }
    };
    stdin.on('data', onData);
  });
}

async function main(): Promise<void> {
  const command = process.argv[2];
  if (
    !command ||
    !['create-initial-admin', 'reset-admin-password', 'revoke-admin-sessions'].includes(command)
  ) {
    console.error(
      'Usage: npm run admin:manage --workspace=server -- <create-initial-admin | reset-admin-password | revoke-admin-sessions>',
    );
    process.exit(1);
  }

  // Security guard: never accept plaintext passwords via CLI flags (prevents shell history / ps leakage)
  if (process.argv.some((arg) => /password/i.test(arg) && arg.startsWith('--'))) {
    console.error(
      'SECURITY_ERROR: Do not pass passwords as CLI arguments. Passwords are read securely via masked prompt.',
    );
    process.exit(1);
  }

  if (!process.env.DATABASE_URL) {
    console.error('CONFIG_ERROR: DATABASE_URL is required to manage PostgreSQL Admin accounts.');
    process.exit(1);
  }

  const prisma = getPrismaClient();

  try {
    if (command === 'create-initial-admin') {
      const email = await promptInput('Initial SUPER_ADMIN Email: ', false);
      const password = await promptInput('Initial SUPER_ADMIN Password (12+ chars, masked): ', true);
      const confirm = await promptInput('Confirm Password (masked): ', true);
      if (password !== confirm) {
        throw new Error('Passwords do not match.');
      }

      const result = await bootstrapInitialAdminPrisma(prisma, {
        BOOTSTRAP_ADMIN_EMAIL: email,
        BOOTSTRAP_ADMIN_PASSWORD: password,
      });

      if (!result.provisioned) {
        console.error(`Aborted: ${result.reason ?? 'Admin already exists.'}`);
        process.exit(1);
      }
      console.log(`Initial SUPER_ADMIN created securely (id: ${result.adminUserId}).`);
      return;
    }

    if (command === 'reset-admin-password') {
      const email = await promptInput('Target Admin Email: ', false);
      const newPassword = await promptInput('New Admin Password (12+ chars, masked): ', true);
      const confirm = await promptInput('Confirm New Password (masked): ', true);
      if (newPassword !== confirm) {
        throw new Error('Passwords do not match.');
      }
      const reason = await promptInput('Audit Reason (optional): ', false);

      const res = await resetAdminPasswordPrisma(prisma, { email, newPassword, reason });
      console.log(
        `Admin password rotated securely (id: ${res.adminUserId}, revokedSessions: ${res.revokedSessionsCount}, auditId: ${res.auditLogId}).`,
      );
      return;
    }

    if (command === 'revoke-admin-sessions') {
      const email = await promptInput('Target Admin Email: ', false);
      const reason = await promptInput('Audit Reason (optional): ', false);
      const res = await revokeAllAdminSessionsPrisma(prisma, { email, reason });
      console.log(
        `Admin sessions revoked (id: ${res.adminUserId}, revokedSessions: ${res.revokedSessionsCount}, auditId: ${res.auditLogId}).`,
      );
    }
  } finally {
    await disconnectPrisma(prisma);
  }
}

const isDirect = process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isDirect) {
  main().catch((err) => {
    console.error('[ADMIN CLI ERROR]', err instanceof Error ? err.message : 'Operation failed.');
    process.exit(1);
  });
}
