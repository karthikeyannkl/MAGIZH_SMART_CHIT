import { Router, type Request, type Response } from 'express';
import {
  AdminSendNotificationSchema,
  type AdminNotificationOverview,
  type AdminNotificationRecordView,
  type MemberNotificationView,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { requireAdminAuth, requireMemberAuth } from '../../middleware/auth.js';

export function createAdminNotificationsRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();
  const adminGuard = requireAdminAuth(store, env);

  router.get('/notifications', adminGuard, (req: Request, res: Response) => {
    const categoryFilter =
      typeof req.query.category === 'string' && req.query.category !== 'ALL'
        ? req.query.category.toUpperCase()
        : undefined;
    const readFilter =
      typeof req.query.readStatus === 'string' && req.query.readStatus !== 'ALL'
        ? req.query.readStatus.toUpperCase()
        : undefined;
    const searchLower =
      typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';

    const profileByUserId = new Map(store.data.memberProfiles.map((p) => [p.userId, p]));
    const userById = new Map(store.data.users.map((u) => [u.id, u]));

    const allMapped: AdminNotificationRecordView[] = store.data.notifications
      .map((n) => {
        const profile = profileByUserId.get(n.userId);
        return {
          id: n.id,
          userId: n.userId,
          memberCode: profile?.memberCode ?? n.userId,
          memberName: profile?.fullName ?? 'Member',
          category: n.category,
          title: n.title,
          body: n.body,
          readAt: n.readAt,
          createdAt: n.createdAt,
        };
      })
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

    const filtered = allMapped.filter((n) => {
      if (categoryFilter && n.category.toUpperCase() !== categoryFilter) return false;
      if (readFilter === 'UNREAD' && n.readAt !== null) return false;
      if (readFilter === 'READ' && n.readAt === null) return false;
      if (searchLower) {
        const hay = `${n.memberCode} ${n.memberName} ${n.title} ${n.body} ${n.category}`.toLowerCase();
        if (!hay.includes(searchLower)) return false;
      }
      return true;
    });

    const overview: AdminNotificationOverview = {
      notifications: filtered,
      summary: {
        totalSent: allMapped.length,
        unreadCount: allMapped.filter((n) => n.readAt === null).length,
        readCount: allMapped.filter((n) => n.readAt !== null).length,
      },
      memberOptions: store.data.memberProfiles
        .map((p) => {
          const user = userById.get(p.userId);
          return {
            userId: p.userId,
            memberCode: p.memberCode,
            fullName: p.fullName,
            status: user?.status ?? 'PENDING',
          };
        })
        .sort((a, b) => a.memberCode.localeCompare(b.memberCode)),
      planOptions: store.data.plans.map((p) => ({
        id: p.id,
        planCode: p.planCode,
        name: p.name,
      })),
    };

    res.status(200).json(overview);
  });

  router.post('/notifications', adminGuard, (req: Request, res: Response) => {
    const parsed = AdminSendNotificationSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please correct the notification details.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { audience, targetMemberId, targetPlanId, category, title, body } = parsed.data;
    const memberUsers = store.data.users.filter((u) => u.userType === 'MEMBER');
    let recipientIds: string[] = [];

    if (audience === 'ALL_ACTIVE_MEMBERS') {
      recipientIds = memberUsers.filter((u) => u.status === 'ACTIVE').map((u) => u.id);
    } else if (audience === 'ALL_MEMBERS') {
      recipientIds = memberUsers.map((u) => u.id);
    } else if (audience === 'PLAN_MEMBERS') {
      const planExists = store.data.plans.some((p) => p.id === targetPlanId);
      if (!planExists) {
        res.status(404).json({
          error: 'PLAN_NOT_FOUND',
          message: 'Selected chit plan was not found.',
        });
        return;
      }
      const uniqueIds = new Set(
        store.data.enrollments
          .filter((e) => e.planId === targetPlanId && e.status === 'ACTIVE')
          .map((e) => e.memberId),
      );
      recipientIds = Array.from(uniqueIds);
    } else if (audience === 'SINGLE_MEMBER') {
      const targetUser = memberUsers.find((u) => u.id === targetMemberId);
      if (!targetUser) {
        res.status(404).json({
          error: 'MEMBER_NOT_FOUND',
          message: 'Selected member account was not found.',
        });
        return;
      }
      recipientIds = [targetUser.id];
    }

    if (recipientIds.length === 0) {
      res.status(400).json({
        error: 'NO_RECIPIENTS',
        message: 'No matching member accounts found for the selected audience.',
      });
      return;
    }

    const created = recipientIds.map((userId) =>
      store.addNotification({
        userId,
        category,
        title,
        body,
      }),
    );

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'ADMIN_NOTIFICATION_SENT',
      entityType: 'Notification',
      entityId: created[0].id,
      oldValues: null,
      newValues: {
        audience,
        targetMemberId: targetMemberId ?? null,
        targetPlanId: targetPlanId ?? null,
        category,
        title,
        recipientCount: created.length,
      },
      reason: `Sent ${category} notification to ${created.length} member(s).`,
      ipAddress: req.ip ?? null,
    });
    store.save();

    res.status(201).json({
      recipientCount: created.length,
      notificationIds: created.map((c) => c.id),
      message: `Notification delivered to ${created.length} member${created.length === 1 ? '' : 's'}.`,
    });
  });

  return router;
}

export function createMemberNotificationsRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();
  const memberGuard = requireMemberAuth(store, env);

  router.get('/notifications', memberGuard, (req: Request, res: Response) => {
    const userId = req.memberAuth!.userId;
    const notifications: MemberNotificationView[] = store.data.notifications
      .filter((n) => n.userId === userId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((n) => ({
        id: n.id,
        category: n.category,
        title: n.title,
        body: n.body,
        readAt: n.readAt,
        createdAt: n.createdAt,
      }));

    res.status(200).json({
      notifications,
      unreadCount: notifications.filter((n) => n.readAt === null).length,
    });
  });

  router.patch('/notifications/:id/read', memberGuard, (req: Request, res: Response) => {
    const userId = req.memberAuth!.userId;
    const notif = store.data.notifications.find(
      (n) => n.id === req.params.id && n.userId === userId,
    );

    if (!notif) {
      res.status(404).json({
        error: 'NOTIFICATION_NOT_FOUND',
        message: 'Notification not found.',
      });
      return;
    }

    if (notif.readAt === null) {
      notif.readAt = new Date().toISOString();
      store.save();
    }

    res.status(200).json({
      notification: {
        id: notif.id,
        category: notif.category,
        title: notif.title,
        body: notif.body,
        readAt: notif.readAt,
        createdAt: notif.createdAt,
      } satisfies MemberNotificationView,
    });
  });

  router.post('/notifications/read-all', memberGuard, (req: Request, res: Response) => {
    const userId = req.memberAuth!.userId;
    const now = new Date().toISOString();
    let updatedCount = 0;

    for (const n of store.data.notifications) {
      if (n.userId === userId && n.readAt === null) {
        n.readAt = now;
        updatedCount++;
      }
    }

    if (updatedCount > 0) {
      store.save();
    }

    res.status(200).json({
      updatedCount,
      message:
        updatedCount > 0
          ? `Marked ${updatedCount} notification${updatedCount === 1 ? '' : 's'} as read.`
          : 'All notifications are already read.',
    });
  });

  return router;
}
