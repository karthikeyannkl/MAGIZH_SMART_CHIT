import { Router, type Request, type Response } from 'express';
import {
  adminApproveAllocationSchema,
  adminRejectAllocationSchema,
  adminUpdateSeatLimitSchema,
  memberAllocationRequestSchema,
  type AdminPlanSeatCapacityView,
  type AllocationRecordView,
  type AllocationRequestView,
  type EligibilitySnapshot,
  type MemberEnrollmentEligibilityView,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type {
  ChitStore,
  StoredEnrollment,
  StoredSeatAllocationRecord,
  StoredSeatAllocationRequest,
} from '../../store/chitStore.js';
import { requireAdminAuth, requireMemberAuth } from '../../middleware/auth.js';
import { getLockedPlanDetailForEnrollment } from '../public/publicPlanCatalog.js';
import { generateRecordId } from '../../security/tokens.js';

function computeEligibilitySnapshot(
  store: ChitStore,
  enrollment: StoredEnrollment,
): EligibilitySnapshot {
  const user = store.data.users.find((u) => u.id === enrollment.memberId);
  const plan = store.data.plans.find((p) => p.id === enrollment.planId);
  const ledgerEntries = store.data.paymentLedger.filter((l) => l.enrollmentId === enrollment.id);
  const approvedMonthsPaidCount = new Set(ledgerEntries.map((l) => l.installmentMonth)).size;
  const totalApprovedPaidPaise = ledgerEntries.reduce((acc, l) => acc + l.amountPaise, 0);

  const alreadyAllocated = store.data.seatAllocationRecords.some(
    (rec) => rec.enrollmentId === enrollment.id,
  );
  const planUsedSeats = store.data.seatAllocationRecords.filter(
    (rec) => rec.planId === enrollment.planId,
  ).length;
  const planMaxSeats = plan?.maxSeats ?? 0;

  return {
    accountActive: user?.status === 'ACTIVE',
    enrollmentActive: enrollment.status === 'ACTIVE',
    approvedMonthsPaidCount,
    totalApprovedPaidPaise,
    alreadyAllocated,
    planUsedSeats,
    planMaxSeats,
    hasAvailableSeatCapacity: planUsedSeats < planMaxSeats,
  };
}

function mapAllocationRequestView(
  store: ChitStore,
  req: StoredSeatAllocationRequest,
): AllocationRequestView {
  const profile = store.data.memberProfiles.find((m) => m.userId === req.memberId);
  const enr = store.data.enrollments.find((e) => e.id === req.enrollmentId);
  return {
    id: req.id,
    enrollmentId: req.enrollmentId,
    enrollmentCode: enr?.enrollmentCode ?? 'UNKNOWN',
    memberId: req.memberId,
    memberCode: profile?.memberCode ?? 'UNKNOWN',
    memberName: profile?.fullName ?? 'Member',
    planId: req.planId,
    planName: req.planName,
    requestedMonth: req.requestedMonth,
    publishedPrizePaise: req.publishedPrizePaise,
    eligibilitySnapshot: req.eligibilitySnapshot,
    memberNote: req.memberNote,
    status: req.status,
    adminRemarks: req.adminRemarks,
    reviewedAt: req.reviewedAt,
    createdAt: req.createdAt,
  };
}

function mapAllocationRecordView(
  store: ChitStore,
  rec: StoredSeatAllocationRecord,
): AllocationRecordView {
  const profile = store.data.memberProfiles.find((m) => m.userId === rec.memberId);
  const enr = store.data.enrollments.find((e) => e.id === rec.enrollmentId);
  const plan = store.data.plans.find((p) => p.id === rec.planId);
  const admin = store.data.adminUsers.find((a) => a.userId === rec.approvedByAdminId);

  return {
    id: rec.id,
    requestId: rec.requestId,
    enrollmentId: rec.enrollmentId,
    enrollmentCode: enr?.enrollmentCode ?? 'UNKNOWN',
    memberId: rec.memberId,
    memberCode: profile?.memberCode ?? 'UNKNOWN',
    memberName: profile?.fullName ?? 'Member',
    planId: rec.planId,
    planName: plan?.name ?? enr?.planName ?? 'Chit Plan',
    seatNumber: rec.seatNumber,
    allocatedMonth: rec.allocatedMonth,
    prizePaise: rec.prizePaise,
    approvedByAdminName: admin?.fullName ?? 'Administrator',
    allocatedAt: rec.allocatedAt,
  };
}

export function createMemberAllocationsRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();
  router.use(requireMemberAuth(store, env));

  /**
   * GET /chit/api/v1/member/allocations
   * Returns member's per-enrollment eligibility snapshots, allocation requests, and finalized history.
   */
  router.get('/allocations', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;

    const myEnrollments = store.data.enrollments.filter((e) => e.memberId === memberId);

    const enrollments: MemberEnrollmentEligibilityView[] = myEnrollments.map((enr) => {
      const eligibility = computeEligibilitySnapshot(store, enr);
      const lockedPlan = getLockedPlanDetailForEnrollment(
        store.data.plans,
        enr.planId,
        enr.planVersionNumber,
      );
      const schedules = lockedPlan?.monthlySchedules ?? [];
      const paidMonths = new Set(
        store.data.paymentLedger
          .filter((l) => l.enrollmentId === enr.id)
          .map((l) => l.installmentMonth),
      );
      const currentSchedule =
        schedules.find((s) => !paidMonths.has(s.monthNumber)) ?? schedules[schedules.length - 1];

      const hasPending = store.data.seatAllocationRequests.some(
        (r) => r.enrollmentId === enr.id && r.status === 'PENDING',
      );

      let blockReason: string | null = null;
      if (!eligibility.enrollmentActive) {
        blockReason = 'Enrollment is not active.';
      } else if (eligibility.alreadyAllocated) {
        blockReason = 'Seat / prize allocation has already been completed for this enrollment.';
      } else if (hasPending) {
        blockReason = 'You already have a pending allocation request for this enrollment.';
      } else if (!eligibility.hasAvailableSeatCapacity) {
        blockReason = 'All configured seats for this plan are currently allocated.';
      }

      return {
        enrollmentId: enr.id,
        enrollmentCode: enr.enrollmentCode,
        planId: enr.planId,
        planName: enr.planName,
        durationMonths: enr.durationMonths,
        currentMonth: currentSchedule?.monthNumber ?? 1,
        eligibility,
        canSubmitRequest: blockReason === null,
        blockReason,
        publishedAllocationRules: lockedPlan?.allocationAndSelectionRules ?? [],
        publishedEligibilityRules: lockedPlan?.prizeEligibility ?? [],
        monthOptions: schedules.map((s) => ({
          monthNumber: s.monthNumber,
          prizePaise: s.prizePaise,
          dueDateLabel: s.dueDateLabel,
        })),
      };
    });

    const requests = store.data.seatAllocationRequests
      .filter((r) => r.memberId === memberId)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((r) => mapAllocationRequestView(store, r));

    const records = store.data.seatAllocationRecords
      .filter((rec) => rec.memberId === memberId)
      .sort((a, b) => Date.parse(b.allocatedAt) - Date.parse(a.allocatedAt))
      .map((rec) => mapAllocationRecordView(store, rec));

    res.status(200).json({ enrollments, requests, records });
  });

  /**
   * POST /chit/api/v1/member/allocations/requests
   */
  router.post('/allocations/requests', (req: Request, res: Response) => {
    const memberId = req.memberAuth!.userId;
    const parsed = memberAllocationRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Please select a valid chit plan enrollment and month.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const input = parsed.data;
    const enrollment = store.data.enrollments.find(
      (e) => e.id === input.enrollmentId && e.memberId === memberId && e.status === 'ACTIVE',
    );
    if (!enrollment) {
      res.status(404).json({
        error: 'ENROLLMENT_NOT_FOUND',
        message: 'Active enrollment not found on your account.',
      });
      return;
    }

    const eligibility = computeEligibilitySnapshot(store, enrollment);
    if (eligibility.alreadyAllocated) {
      res.status(409).json({
        error: 'ALREADY_ALLOCATED',
        message: 'A seat/prize allocation has already been completed for this enrollment.',
      });
      return;
    }

    const duplicatePending = store.data.seatAllocationRequests.find(
      (r) => r.enrollmentId === enrollment.id && r.status === 'PENDING',
    );
    if (duplicatePending) {
      res.status(409).json({
        error: 'DUPLICATE_PENDING_ALLOCATION',
        message: 'You already have a pending allocation request for this plan enrollment.',
      });
      return;
    }

    if (!eligibility.hasAvailableSeatCapacity) {
      res.status(409).json({
        error: 'SEAT_LIMIT_REACHED',
        message: 'All configured seats for this chit plan have been allocated.',
      });
      return;
    }

    const lockedPlan = getLockedPlanDetailForEnrollment(
      store.data.plans,
      enrollment.planId,
      enrollment.planVersionNumber,
    );
    const monthSchedule = lockedPlan?.monthlySchedules.find(
      (s) => s.monthNumber === input.requestedMonth,
    );
    if (!monthSchedule) {
      res.status(400).json({
        error: 'INVALID_MONTH',
        message: `Month ${input.requestedMonth} does not exist in this plan schedule.`,
      });
      return;
    }

    const now = new Date().toISOString();
    const requestRecord: StoredSeatAllocationRequest = {
      id: generateRecordId('alr'),
      enrollmentId: enrollment.id,
      memberId,
      planId: enrollment.planId,
      planName: enrollment.planName,
      requestedMonth: input.requestedMonth,
      publishedPrizePaise: monthSchedule.prizePaise,
      eligibilitySnapshot: eligibility,
      memberNote: input.memberNote?.trim() || null,
      status: 'PENDING',
      adminRemarks: null,
      reviewedByAdminId: null,
      reviewedAt: null,
      createdAt: now,
    };

    store.data.seatAllocationRequests.push(requestRecord);
    store.save();

    res.status(201).json({
      request: mapAllocationRequestView(store, requestRecord),
      message: `Seat / prize allocation request for ${enrollment.planName} (Month ${input.requestedMonth}) submitted for Admin review.`,
    });
  });

  return router;
}

export function createAdminAllocationsRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();
  router.use(requireAdminAuth(store, env, 'allocations.manage'));

  /**
   * GET /chit/api/v1/admin/allocations/overview
   */
  router.get('/allocations/overview', (req: Request, res: Response) => {
    const statusFilter =
      typeof req.query.status === 'string' ? req.query.status.toUpperCase() : 'ALL';

    const seatCapacities: AdminPlanSeatCapacityView[] = store.data.plans.map((p) => ({
      planId: p.id,
      planCode: p.planCode,
      planName: p.name,
      status: p.status,
      allocatedSeats: store.data.seatAllocationRecords.filter((rec) => rec.planId === p.id).length,
      maxSeats: p.maxSeats,
      pendingRequests: store.data.seatAllocationRequests.filter(
        (r) => r.planId === p.id && r.status === 'PENDING',
      ).length,
    }));

    const requests = store.data.seatAllocationRequests
      .filter((r) => statusFilter === 'ALL' || r.status === statusFilter)
      .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
      .map((r) => mapAllocationRequestView(store, r));

    const records = store.data.seatAllocationRecords
      .sort((a, b) => Date.parse(b.allocatedAt) - Date.parse(a.allocatedAt))
      .map((rec) => mapAllocationRecordView(store, rec));

    res.status(200).json({ seatCapacities, requests, records });
  });

  /**
   * PATCH /chit/api/v1/admin/allocations/plans/:planId/seat-limit
   */
  router.patch('/allocations/plans/:planId/seat-limit', (req: Request, res: Response) => {
    const rawId = req.params.planId;
    const planId = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminUpdateSeatLimitSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Enter a valid seat limit and audit reason (min 5 chars).',
      });
      return;
    }

    const plan = store.data.plans.find((p) => p.id === planId);
    if (!plan) {
      res.status(404).json({ error: 'PLAN_NOT_FOUND', message: 'Chit plan not found.' });
      return;
    }

    const allocatedSeats = store.data.seatAllocationRecords.filter(
      (rec) => rec.planId === plan.id,
    ).length;
    if (parsed.data.maxSeats < allocatedSeats) {
      res.status(400).json({
        error: 'SEAT_LIMIT_BELOW_ALLOCATED',
        message: `Cannot lower max seats below ${allocatedSeats} already allocated seat(s).`,
      });
      return;
    }

    const oldMax = plan.maxSeats;
    plan.maxSeats = parsed.data.maxSeats;
    plan.updatedAt = new Date().toISOString();

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'PLAN_SEAT_LIMIT_UPDATED',
      entityType: 'ChitPlan',
      entityId: plan.id,
      oldValues: { maxSeats: oldMax },
      newValues: { maxSeats: plan.maxSeats },
      reason: parsed.data.reason,
      ipAddress: req.ip ?? null,
    });

    store.save();

    res.status(200).json({
      planId: plan.id,
      maxSeats: plan.maxSeats,
      message: `Seat limit for "${plan.name}" updated to ${plan.maxSeats} and logged in audit history.`,
    });
  });

  /**
   * POST /chit/api/v1/admin/allocations/requests/:id/approve
   * Strictly assigns published schedule prize amount & next available seat number (zero random logic).
   */
  router.post('/allocations/requests/:id/approve', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminApproveAllocationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: 'VALIDATION_ERROR', message: 'Invalid approval payload.' });
      return;
    }

    const request = store.data.seatAllocationRequests.find((r) => r.id === id);
    if (!request) {
      res.status(404).json({ error: 'REQUEST_NOT_FOUND', message: 'Allocation request not found.' });
      return;
    }

    if (request.status !== 'PENDING') {
      res.status(409).json({
        error: 'ALREADY_REVIEWED',
        message: `This allocation request has already been marked as ${request.status}.`,
      });
      return;
    }

    const plan = store.data.plans.find((p) => p.id === request.planId);
    if (!plan) {
      res.status(404).json({ error: 'PLAN_NOT_FOUND', message: 'Associated plan not found.' });
      return;
    }

    const existingPlanRecords = store.data.seatAllocationRecords.filter(
      (rec) => rec.planId === plan.id,
    );
    if (existingPlanRecords.length >= plan.maxSeats) {
      res.status(409).json({
        error: 'SEAT_LIMIT_REACHED',
        message: `Maximum seat capacity (${plan.maxSeats}) has been reached for "${plan.name}".`,
      });
      return;
    }

    const alreadyAllocatedForEnrollment = store.data.seatAllocationRecords.some(
      (rec) => rec.enrollmentId === request.enrollmentId,
    );
    if (alreadyAllocatedForEnrollment) {
      res.status(409).json({
        error: 'ENROLLMENT_ALREADY_ALLOCATED',
        message: 'This enrollment already has a finalized seat/prize allocation.',
      });
      return;
    }

    const usedNumbers = new Set(existingPlanRecords.map((rec) => rec.seatNumber));
    let assignedSeat = parsed.data.seatNumber;
    if (assignedSeat !== undefined) {
      if (usedNumbers.has(assignedSeat)) {
        res.status(409).json({
          error: 'SEAT_NUMBER_TAKEN',
          message: `Seat #${assignedSeat} is already allocated on this plan.`,
        });
        return;
      }
    } else {
      assignedSeat = 1;
      while (usedNumbers.has(assignedSeat)) assignedSeat++;
    }

    const now = new Date().toISOString();
    request.status = 'APPROVED';
    request.adminRemarks = parsed.data.adminRemarks ?? null;
    request.reviewedByAdminId = req.adminAuth!.userId;
    request.reviewedAt = now;

    const record: StoredSeatAllocationRecord = {
      id: generateRecordId('alc'),
      requestId: request.id,
      enrollmentId: request.enrollmentId,
      memberId: request.memberId,
      planId: request.planId,
      seatNumber: assignedSeat,
      allocatedMonth: request.requestedMonth,
      prizePaise: request.publishedPrizePaise,
      approvedByAdminId: req.adminAuth!.userId,
      allocatedAt: now,
    };
    store.data.seatAllocationRecords.push(record);

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'SEAT_ALLOCATION_APPROVED',
      entityType: 'SeatAllocationRequest',
      entityId: request.id,
      oldValues: { status: 'PENDING' },
      newValues: {
        status: 'APPROVED',
        allocationRecordId: record.id,
        seatNumber: assignedSeat,
        allocatedMonth: request.requestedMonth,
        prizePaise: request.publishedPrizePaise,
      },
      reason: parsed.data.adminRemarks ?? 'Approved per published plan terms',
      ipAddress: req.ip ?? null,
    });

    store.addNotification({
      userId: request.memberId,
      category: 'ALLOCATION',
      title: 'Seat / Prize Allocation Approved',
      body: `Your Month ${request.requestedMonth} allocation request for ${request.planName} has been approved (Seat #${assignedSeat}).`,
    });

    store.save();

    res.status(200).json({
      status: 'APPROVED',
      record: mapAllocationRecordView(store, record),
      message: `Seat #${assignedSeat} allocated for Month ${request.requestedMonth} and recorded in allocation & audit history.`,
    });
  });

  /**
   * POST /chit/api/v1/admin/allocations/requests/:id/reject
   */
  router.post('/allocations/requests/:id/reject', (req: Request, res: Response) => {
    const rawId = req.params.id;
    const id = Array.isArray(rawId) ? rawId[0] : rawId;
    const parsed = adminRejectAllocationSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Provide clear rejection remarks (at least 3 characters).',
      });
      return;
    }

    const request = store.data.seatAllocationRequests.find((r) => r.id === id);
    if (!request) {
      res.status(404).json({ error: 'REQUEST_NOT_FOUND', message: 'Allocation request not found.' });
      return;
    }

    if (request.status !== 'PENDING') {
      res.status(409).json({
        error: 'ALREADY_REVIEWED',
        message: `This allocation request has already been marked as ${request.status}.`,
      });
      return;
    }

    const now = new Date().toISOString();
    request.status = 'REJECTED';
    request.adminRemarks = parsed.data.adminRemarks;
    request.reviewedByAdminId = req.adminAuth!.userId;
    request.reviewedAt = now;

    store.recordAuditLog({
      adminUserId: req.adminAuth!.userId,
      action: 'SEAT_ALLOCATION_REJECTED',
      entityType: 'SeatAllocationRequest',
      entityId: request.id,
      oldValues: { status: 'PENDING' },
      newValues: { status: 'REJECTED' },
      reason: parsed.data.adminRemarks,
      ipAddress: req.ip ?? null,
    });

    store.addNotification({
      userId: request.memberId,
      category: 'ALLOCATION',
      title: 'Seat / Prize Allocation Request Declined',
      body: `Your Month ${request.requestedMonth} request for ${request.planName} was declined: ${parsed.data.adminRemarks}`,
    });

    store.save();

    res.status(200).json({
      status: 'REJECTED',
      requestId: request.id,
      message: 'Allocation request rejected and logged in audit history.',
    });
  });

  return router;
}
