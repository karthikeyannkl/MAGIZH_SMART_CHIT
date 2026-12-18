import type { NextFunction, Request, Response } from 'express';
import type { AppEnv } from '../config/env.js';
import type { ChitStore } from '../store/chitStore.js';
import { hashOpaqueToken } from '../security/tokens.js';

export interface MemberAuthContext {
  userId: string;
  memberCode: string;
  sessionId: string;
}

export interface AdminAuthContext {
  userId: string;
  fullName: string;
  roleName: string;
  permissions: string[];
  sessionId: string;
}

declare global {
  namespace Express {
    interface Request {
      memberAuth?: MemberAuthContext;
      adminAuth?: AdminAuthContext;
    }
  }
}

export function requireMemberAuth(store: ChitStore, env: AppEnv) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rawToken = req.cookies?.[env.MEMBER_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      res.status(401).json({
        error: 'MEMBER_UNAUTHORIZED',
        message: 'Please log in to your Member Portal to continue.',
      });
      return;
    }

    const tokenHash = hashOpaqueToken(rawToken);
    const now = Date.now();
    const session = store.data.sessions.find(
      (s) =>
        s.tokenHash === tokenHash &&
        s.portalScope === 'MEMBER' &&
        s.revokedAt === null &&
        Date.parse(s.expiresAt) > now,
    );

    if (!session) {
      res.status(401).json({
        error: 'SESSION_EXPIRED',
        message: 'Your session has expired. Please log in again.',
      });
      return;
    }

    const user = store.data.users.find((u) => u.id === session.userId && u.userType === 'MEMBER');
    const profile = store.data.memberProfiles.find((m) => m.userId === session.userId);
    if (!user || !profile || user.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'ACCOUNT_NOT_ACTIVE',
        message: 'Your member account is not active. Contact Admin for assistance.',
      });
      return;
    }

    req.memberAuth = {
      userId: user.id,
      memberCode: profile.memberCode,
      sessionId: session.id,
    };
    next();
  };
}

export function requireAdminAuth(store: ChitStore, env: AppEnv, requiredPermission?: string) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const rawToken = req.cookies?.[env.ADMIN_COOKIE_NAME] as string | undefined;
    if (!rawToken) {
      res.status(401).json({
        error: 'ADMIN_UNAUTHORIZED',
        message: 'Administrator authentication is required.',
      });
      return;
    }

    const tokenHash = hashOpaqueToken(rawToken);
    const now = Date.now();
    const session = store.data.sessions.find(
      (s) =>
        s.tokenHash === tokenHash &&
        s.portalScope === 'ADMIN' &&
        s.revokedAt === null &&
        Date.parse(s.expiresAt) > now,
    );

    if (!session) {
      res.status(401).json({
        error: 'ADMIN_SESSION_EXPIRED',
        message: 'Your administrator session has expired. Please log in again.',
      });
      return;
    }

    const user = store.data.users.find((u) => u.id === session.userId && u.userType === 'ADMIN');
    const admin = store.data.adminUsers.find((a) => a.userId === session.userId);
    if (!user || !admin || user.status !== 'ACTIVE') {
      res.status(403).json({
        error: 'ADMIN_FORBIDDEN',
        message: 'Administrator access is denied.',
      });
      return;
    }

    if (requiredPermission && !admin.permissions.includes(requiredPermission)) {
      res.status(403).json({
        error: 'INSUFFICIENT_PERMISSION',
        message: `Missing required permission: ${requiredPermission}`,
      });
      return;
    }

    req.adminAuth = {
      userId: user.id,
      fullName: admin.fullName,
      roleName: admin.roleName,
      permissions: admin.permissions,
      sessionId: session.id,
    };
    next();
  };
}
