import { createPublicKey, verify as cryptoVerify } from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import {
  ssoBackchannelLogoutSchema,
  ssoExchangeSchema,
  ssoLinkAccountSchema,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { verifyPassword } from '../../security/password.js';
import { generateOpaqueToken, generateRecordId, hashOpaqueToken } from '../../security/tokens.js';

export interface VerifiedShoppingAssertion {
  iss: string;
  aud: string;
  sub: string; // Immutable MAGIZH SHOPPING Member ID
  jti: string; // Unique single-use nonce
  iat: number;
  exp: number;
  profile?: {
    fullName?: string;
    mobile?: string;
    email?: string;
    townCity?: string;
  };
}

function base64UrlDecode(segment: string): Buffer {
  const normalized = segment.replace(/-/g, '+').replace(/_/g, '/');
  const pad = normalized.length % 4 === 0 ? '' : '='.repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + pad, 'base64');
}

/**
 * Cryptographically verifies a short-lived Ed25519 (EdDSA) or RS256 signed JWT assertion
 * issued by the future MAGIZH SHOPPING backend using only Shopping's public key PEM.
 * NEVER accepts unsigned (`alg: none`), symmetric, expired, or overly long-lived tokens.
 */
export function verifySignedShoppingJwt(
  token: string,
  env: AppEnv,
): { ok: true; payload: VerifiedShoppingAssertion } | { ok: false; code: string; message: string } {
  if (!env.SHOPPING_SSO_PUBLIC_KEY_PEM) {
    return { ok: false, code: 'SSO_NOT_CONFIGURED', message: 'Shopping SSO public key is not configured.' };
  }

  const parts = token.split('.');
  if (parts.length !== 3) {
    return { ok: false, code: 'INVALID_SSO_TOKEN', message: 'Malformed SSO assertion token.' };
  }

  const [headerB64, payloadB64, sigB64] = parts;
  let header: { alg?: string };
  let payload: Partial<VerifiedShoppingAssertion>;
  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as { alg?: string };
    payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as Partial<VerifiedShoppingAssertion>;
  } catch {
    return { ok: false, code: 'INVALID_SSO_TOKEN', message: 'Unable to parse SSO assertion.' };
  }

  const alg = header.alg;
  if (alg !== 'EdDSA' && alg !== 'RS256') {
    return {
      ok: false,
      code: 'UNSUPPORTED_SSO_ALG',
      message: 'Only asymmetric EdDSA (Ed25519) or RS256 SSO assertions are accepted.',
    };
  }

  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`, 'utf8');
  const signature = base64UrlDecode(sigB64);

  let signatureValid = false;
  try {
    const publicKey = createPublicKey(env.SHOPPING_SSO_PUBLIC_KEY_PEM.replace(/\\n/g, '\n'));
    if (alg === 'EdDSA') {
      signatureValid = cryptoVerify(null, signingInput, publicKey, signature);
    } else {
      signatureValid = cryptoVerify('RSA-SHA256', signingInput, publicKey, signature);
    }
  } catch {
    signatureValid = false;
  }

  if (!signatureValid) {
    return { ok: false, code: 'INVALID_SSO_SIGNATURE', message: 'SSO assertion signature verification failed.' };
  }

  const nowSec = Math.floor(Date.now() / 1000);
  if (payload.iss !== env.SHOPPING_SSO_ISSUER || payload.aud !== env.SHOPPING_SSO_AUDIENCE) {
    return { ok: false, code: 'INVALID_SSO_CLAIMS', message: 'SSO issuer or audience mismatch.' };
  }
  if (
    typeof payload.sub !== 'string' ||
    payload.sub.trim().length < 3 ||
    typeof payload.jti !== 'string' ||
    payload.jti.trim().length < 8
  ) {
    return { ok: false, code: 'INVALID_SSO_CLAIMS', message: 'SSO subject (sub) and nonce (jti) are required.' };
  }
  if (
    typeof payload.iat !== 'number' ||
    typeof payload.exp !== 'number' ||
    payload.exp <= nowSec ||
    payload.exp - payload.iat > env.SHOPPING_SSO_MAX_TTL_SECONDS
  ) {
    return {
      ok: false,
      code: 'EXPIRED_OR_INVALID_TTL',
      message: `SSO assertion is expired or exceeds maximum ${env.SHOPPING_SSO_MAX_TTL_SECONDS}s lifetime.`,
    };
  }

  return {
    ok: true,
    payload: {
      iss: payload.iss,
      aud: payload.aud,
      sub: payload.sub.trim().toUpperCase(),
      jti: payload.jti.trim(),
      iat: payload.iat,
      exp: payload.exp,
      profile: payload.profile,
    },
  };
}

function cookieOptions(env: AppEnv, maxAgeMs: number) {
  return {
    httpOnly: true,
    secure: env.NODE_ENV === 'production' || env.NODE_ENV === 'staging' || env.COOKIE_SAME_SITE === 'none',
    sameSite: env.COOKIE_SAME_SITE,
    path: `${env.APP_BASE_PATH.replace(/\/$/, '')}/api/v1`,
    maxAge: maxAgeMs,
  };
}

/**
 * Future MAGIZH SHOPPING Integration Router.
 * - STRICTLY DISABLED BY DEFAULT (`SHOPPING_SSO_ENABLED=false`).
 * - Zero connection to B5, B5 Coins, B5 referral levels, or B5 database.
 * - Admin Portal (`/chit/admin`) is 100% excluded from SSO.
 * - Standalone Smart Chit login always remains operational independently.
 */
export function createShoppingIntegrationRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();

  function requireSsoEnabled(_req: Request, res: Response, next: () => void): void {
    if (!env.SHOPPING_SSO_ENABLED) {
      res.status(503).json({
        error: 'SSO_DISABLED',
        message:
          'MAGIZH SHOPPING SSO integration is currently disabled. Please use standard MAGIZH SMART CHIT login.',
      });
      return;
    }
    next();
  }

  function consumeNonceOnce(jti: string, expUnixSec: number): boolean {
    const existing = store.data.ssoConsumedNonces.find((n) => n.jti === jti);
    if (existing) return false;
    store.data.ssoConsumedNonces.push({
      jti,
      provider: 'MAGIZH_SHOPPING',
      expiresAt: new Date(expUnixSec * 1000).toISOString(),
      consumedAt: new Date().toISOString(),
    });
    return true;
  }

  /**
   * GET /chit/api/v1/auth/sso/status
   * Public status probe showing whether future Shopping SSO is enabled or standalone-only.
   */
  router.get('/sso/status', (_req: Request, res: Response) => {
    res.status(200).json({
      provider: 'MAGIZH_SHOPPING',
      ssoEnabled: env.SHOPPING_SSO_ENABLED,
      standaloneLoginOperational: true,
    });
  });

  /**
   * POST /chit/api/v1/auth/sso/exchange
   * Exchanges a single-use 60-second Shopping-signed assertion for an independent Chit session
   * (only if already mapped, VERIFIED, and ACTIVE). Never bypasses Admin approval and never
   * auto-logs in by mobile number alone.
   */
  router.post('/sso/exchange', requireSsoEnabled, async (req: Request, res: Response) => {
    const parsed = ssoExchangeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Signed SSO assertion is required.',
      });
      return;
    }

    const verified = verifySignedShoppingJwt(parsed.data.assertion, env);
    if (!verified.ok) {
      res.status(401).json({ error: verified.code, message: verified.message });
      return;
    }

    const { sub: externalMemberId, jti, exp, profile } = verified.payload;
    if (!consumeNonceOnce(jti, exp)) {
      res.status(401).json({
        error: 'SSO_NONCE_REPLAYED',
        message: 'This one-time SSO assertion has already been used.',
      });
      return;
    }

    const mapping = store.data.externalIdentities.find(
      (ext) =>
        ext.provider === 'MAGIZH_SHOPPING' &&
        ext.externalMemberId.toUpperCase() === externalMemberId &&
        ext.linkStatus !== 'REVOKED',
    );

    if (mapping) {
      const user = store.data.users.find(
        (u) => u.id === mapping.userId && u.userType === 'MEMBER',
      );
      if (!user) {
        await store.commit();
        res.status(404).json({
          error: 'MAPPED_ACCOUNT_NOT_FOUND',
          message: 'Mapped Smart Chit member account was not found.',
        });
        return;
      }

      if (user.status === 'PENDING' || mapping.linkStatus === 'PENDING_APPROVAL') {
        await store.commit();
        res.status(200).json({
          action: 'PENDING_APPROVAL',
          externalShoppingMemberId: externalMemberId,
          message:
            'Your MAGIZH SMART CHIT account is Pending Admin Approval. Dashboard access unlocks once approved.',
        });
        return;
      }

      if (user.status !== 'ACTIVE') {
        await store.commit();
        res.status(403).json({
          error: 'ACCOUNT_NOT_ACTIVE',
          message: 'Your MAGIZH SMART CHIT account is not active. Please contact support.',
        });
        return;
      }

      // Mint a fresh, independent Smart Chit session cookie (strictly scoped to /chit/api/v1)
      const rawToken = generateOpaqueToken(32);
      const maxAgeMs = env.MEMBER_SESSION_HOURS * 60 * 60 * 1000;
      const now = new Date();
      store.data.sessions.push({
        id: generateRecordId('ses_sso'),
        userId: user.id,
        portalScope: 'MEMBER',
        tokenHash: hashOpaqueToken(rawToken),
        expiresAt: new Date(now.getTime() + maxAgeMs).toISOString(),
        revokedAt: null,
        ipAddress: req.ip ?? null,
        userAgent: req.get('user-agent') ?? null,
        createdAt: now.toISOString(),
      });
      await store.commit();

      const memberProfile = store.data.memberProfiles.find((m) => m.userId === user.id);
      res.cookie(env.MEMBER_COOKIE_NAME, rawToken, cookieOptions(env, maxAgeMs));
      res.status(200).json({
        action: 'AUTHENTICATED',
        memberCode: memberProfile?.memberCode ?? null,
        externalShoppingMemberId: externalMemberId,
      });
      return;
    }

    // Not yet mapped: check if an existing independent Smart Chit account matches mobile/email
    const candidateByContact =
      profile?.mobile || profile?.email
        ? store.data.users.find(
            (u) =>
              u.userType === 'MEMBER' &&
              ((profile.mobile && u.mobile === profile.mobile) ||
                (profile.email && u.email.toLowerCase() === profile.email.toLowerCase())),
          )
        : undefined;

    await store.commit();

    if (candidateByContact) {
      // Security rule: NEVER auto-login by mobile number alone; require one-time password link!
      res.status(200).json({
        action: 'LINK_REQUIRED',
        externalShoppingMemberId: externalMemberId,
        message:
          'An existing MAGIZH SMART CHIT account was found. Verify your Smart Chit password once to link your Shopping Member ID.',
      });
      return;
    }

    res.status(200).json({
      action: 'REGISTRATION_REQUIRED',
      externalShoppingMemberId: externalMemberId,
      prefill: {
        fullName: profile?.fullName ?? '',
        mobile: profile?.mobile ?? '',
        email: profile?.email ?? '',
        townCity: profile?.townCity ?? '',
      },
      message: 'Browse available chit plans and complete Smart Chit registration to apply.',
    });
  });

  /**
   * POST /chit/api/v1/auth/sso/link-account
   * Safely links an existing standalone Smart Chit account to a verified MAGIZH SHOPPING Member ID
   * after explicit password verification (never auto-links via mobile alone).
   */
  router.post('/sso/link-account', requireSsoEnabled, async (req: Request, res: Response) => {
    const parsed = ssoLinkAccountSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Provide a valid SSO assertion, registered mobile number, and Smart Chit password.',
      });
      return;
    }

    const verified = verifySignedShoppingJwt(parsed.data.assertion, env);
    if (!verified.ok) {
      res.status(401).json({ error: verified.code, message: verified.message });
      return;
    }

    const { sub: externalMemberId, jti, exp } = verified.payload;
    if (!consumeNonceOnce(jti, exp)) {
      res.status(401).json({
        error: 'SSO_NONCE_REPLAYED',
        message: 'This one-time SSO assertion has already been used.',
      });
      return;
    }

    const user = store.data.users.find(
      (u) => u.mobile === parsed.data.mobile && u.userType === 'MEMBER',
    );
    if (!user || !(await verifyPassword(user.passwordHash, parsed.data.password))) {
      await store.commit();
      res.status(401).json({
        error: 'INVALID_CREDENTIALS',
        message: 'Invalid MAGIZH SMART CHIT mobile number or password.',
      });
      return;
    }

    if (user.status !== 'ACTIVE') {
      await store.commit();
      res.status(403).json({
        error: 'ACCOUNT_NOT_ACTIVE',
        message: 'Only active MAGIZH SMART CHIT accounts can be linked.',
      });
      return;
    }

    const conflict = store.data.externalIdentities.find(
      (ext) =>
        ext.provider === 'MAGIZH_SHOPPING' &&
        ext.linkStatus !== 'REVOKED' &&
        (ext.externalMemberId.toUpperCase() === externalMemberId || ext.userId === user.id),
    );
    if (conflict) {
      await store.commit();
      res.status(409).json({
        error: 'IDENTITY_ALREADY_LINKED',
        message: 'Either this Shopping Member ID or Smart Chit account is already linked.',
      });
      return;
    }

    const now = new Date();
    store.data.externalIdentities.push({
      id: generateRecordId('ext'),
      userId: user.id,
      provider: 'MAGIZH_SHOPPING',
      externalMemberId,
      linkStatus: 'VERIFIED',
      linkedAt: now.toISOString(),
      revokedAt: null,
    });

    const rawToken = generateOpaqueToken(32);
    const maxAgeMs = env.MEMBER_SESSION_HOURS * 60 * 60 * 1000;
    store.data.sessions.push({
      id: generateRecordId('ses_sso'),
      userId: user.id,
      portalScope: 'MEMBER',
      tokenHash: hashOpaqueToken(rawToken),
      expiresAt: new Date(now.getTime() + maxAgeMs).toISOString(),
      revokedAt: null,
      ipAddress: req.ip ?? null,
      userAgent: req.get('user-agent') ?? null,
      createdAt: now.toISOString(),
    });
    await store.commit();

    res.cookie(env.MEMBER_COOKIE_NAME, rawToken, cookieOptions(env, maxAgeMs));
    res.status(200).json({
      status: 'LINKED_AND_AUTHENTICATED',
      externalShoppingMemberId: externalMemberId,
      message: 'Your MAGIZH SHOPPING Member ID is now securely linked to your Smart Chit account.',
    });
  });

  /**
   * POST /chit/api/v1/auth/sso/backchannel-logout
   * Signed server-to-server webhook allowing MAGIZH SHOPPING logout to immediately revoke
   * all active Smart Chit member sessions for that mapped Shopping Member ID.
   */
  router.post('/sso/backchannel-logout', requireSsoEnabled, async (req: Request, res: Response) => {
    const parsed = ssoBackchannelLogoutSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Signed logout token is required.' });
      return;
    }

    const verified = verifySignedShoppingJwt(parsed.data.logoutToken, env);
    if (!verified.ok) {
      res.status(401).json({ error: verified.code, message: verified.message });
      return;
    }

    const { sub: externalMemberId, jti, exp } = verified.payload;
    if (!consumeNonceOnce(jti, exp)) {
      res.status(401).json({
        error: 'SSO_NONCE_REPLAYED',
        message: 'This logout token has already been processed.',
      });
      return;
    }

    const mapping = store.data.externalIdentities.find(
      (ext) =>
        ext.provider === 'MAGIZH_SHOPPING' &&
        ext.externalMemberId.toUpperCase() === externalMemberId &&
        ext.linkStatus !== 'REVOKED',
    );

    let revokedCount = 0;
    if (mapping) {
      const nowIso = new Date().toISOString();
      for (const s of store.data.sessions) {
        if (s.userId === mapping.userId && s.portalScope === 'MEMBER' && s.revokedAt === null) {
          s.revokedAt = nowIso;
          revokedCount += 1;
        }
      }
    }

    await store.commit();
    res.status(200).json({
      status: 'LOGGED_OUT',
      revokedSessions: revokedCount,
    });
  });

  return router;
}
