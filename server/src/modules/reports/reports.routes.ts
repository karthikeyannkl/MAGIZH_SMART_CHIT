import { Router, type Request, type Response } from 'express';
import {
  formatINRFromPaise,
  ReportQuerySchema,
  type CommissionReportRow,
  type CommissionReportSummary,
  type MemberReportRow,
  type MemberReportSummary,
  type PaymentReportRow,
  type PaymentReportSummary,
  type ReferralReportRow,
  type ReferralReportSummary,
  type ReportPlanOption,
} from '@magizh/shared';
import type { AppEnv } from '../../config/env.js';
import type { ChitStore } from '../../store/chitStore.js';
import { requireAdminAuth } from '../../middleware/auth.js';

const IST_OFFSET_MS = 330 * 60 * 1000;

function toIstDateKey(iso: string): string {
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return '';
  const ist = new Date(ms + IST_OFFSET_MS);
  const y = ist.getUTCFullYear();
  const m = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const d = String(ist.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isWithinDateRange(iso: string, fromDate?: string, toDate?: string): boolean {
  if (!fromDate && !toDate) return true;
  const dateKey = toIstDateKey(iso);
  if (!dateKey) return false;
  if (fromDate && dateKey < fromDate) return false;
  if (toDate && dateKey > toDate) return false;
  return true;
}

/**
 * RFC-4180 CSV escaping with spreadsheet formula-injection hardening.
 */
function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const sanitized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(sanitized)) {
    return `"${sanitized.replace(/"/g, '""')}"`;
  }
  return sanitized;
}

function toCsv(headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): string {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(',')),
  ];
  return `${lines.join('\r\n')}\r\n`;
}

function paiseToRupeesDecimal(paise: number | null | undefined): string {
  if (paise === null || paise === undefined) return '';
  return (paise / 100).toFixed(2);
}

export function createAdminReportsRouter(store: ChitStore, env: AppEnv): Router {
  const router = Router();
  const adminReportsGuard = requireAdminAuth(store, env, 'reports.read');

  function getPlanOptions(): ReportPlanOption[] {
    return store.data.plans.map((p) => ({
      id: p.id,
      planCode: p.planCode,
      name: p.name,
    }));
  }

  router.get('/reports/:type', adminReportsGuard, (req: Request, res: Response) => {
    const reportType = String(req.params.type ?? '').toLowerCase();
    if (!['members', 'payments', 'referrals', 'commissions'].includes(reportType)) {
      res.status(400).json({
        error: 'INVALID_REPORT_TYPE',
        message: 'Report type must be one of: members, payments, referrals, commissions.',
      });
      return;
    }

    const parsed = ReportQuerySchema.safeParse({
      fromDate: typeof req.query.fromDate === 'string' ? req.query.fromDate : undefined,
      toDate: typeof req.query.toDate === 'string' ? req.query.toDate : undefined,
      planId: typeof req.query.planId === 'string' ? req.query.planId : undefined,
      status: typeof req.query.status === 'string' ? req.query.status : undefined,
      search: typeof req.query.search === 'string' ? req.query.search : undefined,
      format: typeof req.query.format === 'string' ? req.query.format : undefined,
    });

    if (!parsed.success) {
      res.status(400).json({
        error: 'VALIDATION_ERROR',
        message: 'Invalid report filter parameters.',
        fieldErrors: parsed.error.flatten().fieldErrors,
      });
      return;
    }

    const { fromDate, toDate, planId, status, search, format } = parsed.data;
    const planFilter = planId && planId !== 'ALL' ? planId : undefined;
    const statusFilter = status && status !== 'ALL' ? status.toUpperCase() : undefined;
    const searchLower = search?.trim().toLowerCase() ?? '';
    const planOptions = getPlanOptions();

    const userById = new Map(store.data.users.map((u) => [u.id, u]));
    const profileByUserId = new Map(store.data.memberProfiles.map((p) => [p.userId, p]));
    const planById = new Map(store.data.plans.map((p) => [p.id, p]));
    const enrollmentById = new Map(store.data.enrollments.map((e) => [e.id, e]));

    const sendCsv = (filename: string, csvContent: string, rowCount: number) => {
      store.recordAuditLog({
        adminUserId: req.adminAuth!.userId,
        action: 'REPORT_CSV_EXPORTED',
        entityType: 'Report',
        entityId: reportType,
        oldValues: null,
        newValues: {
          reportType,
          rowCount,
          fromDate: fromDate || null,
          toDate: toDate || null,
          planId: planFilter ?? null,
          status: statusFilter ?? null,
        },
        reason: `Exported ${reportType} report CSV (${rowCount} rows).`,
        ipAddress: req.ip ?? null,
      });
      store.save();

      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Cache-Control', 'private, no-store');
      res.status(200).send(csvContent);
    };

    if (reportType === 'members') {
      const rows: MemberReportRow[] = store.data.memberProfiles
        .map((profile) => {
          const user = userById.get(profile.userId);
          if (!user) return null;

          const enrollments = store.data.enrollments.filter((e) => e.memberId === profile.userId);
          const pendingRequests = store.data.activationRequests.filter(
            (r) => r.memberId === profile.userId && r.status === 'PENDING',
          );

          if (planFilter) {
            const hasPlan =
              enrollments.some((e) => e.planId === planFilter) ||
              pendingRequests.some((r) => r.planId === planFilter);
            if (!hasPlan) return null;
          }

          if (statusFilter && user.status !== statusFilter) return null;
          if (!isWithinDateRange(user.createdAt, fromDate || undefined, toDate || undefined)) {
            return null;
          }

          if (searchLower) {
            const hay = `${profile.memberCode} ${profile.fullName} ${user.mobile} ${user.email} ${profile.townCity}`.toLowerCase();
            if (!hay.includes(searchLower)) return null;
          }

          const approvedLedger = store.data.paymentLedger.filter(
            (l) => l.memberId === profile.userId && (!planFilter || l.planId === planFilter),
          );
          const pendingSubmissions = store.data.paymentSubmissions.filter((s) => {
            if (s.memberId !== profile.userId || s.status !== 'PENDING') return false;
            if (!planFilter) return true;
            const enr = enrollmentById.get(s.enrollmentId);
            return enr?.planId === planFilter;
          });

          const activeEnrollments = enrollments.filter(
            (e) => e.status === 'ACTIVE' && (!planFilter || e.planId === planFilter),
          );
          const scopedPending = pendingRequests.filter((r) => !planFilter || r.planId === planFilter);

          return {
            memberId: profile.userId,
            memberCode: profile.memberCode,
            fullName: profile.fullName,
            mobile: user.mobile,
            email: user.email,
            townCity: profile.townCity,
            status: user.status,
            referralCode: profile.referralCode,
            activePlanCount: activeEnrollments.length,
            pendingPlanCount: scopedPending.length,
            totalApprovedPaymentsPaise: approvedLedger.reduce((sum, l) => sum + l.amountPaise, 0),
            totalPendingPaymentsPaise: pendingSubmissions.reduce(
              (sum, s) => sum + s.submittedAmountPaise,
              0,
            ),
            registeredAt: user.createdAt,
          } satisfies MemberReportRow;
        })
        .filter((r): r is MemberReportRow => r !== null)
        .sort((a, b) => Date.parse(b.registeredAt) - Date.parse(a.registeredAt));

      const summary: MemberReportSummary = {
        totalMembers: rows.length,
        activeMembers: rows.filter((r) => r.status === 'ACTIVE').length,
        pendingMembers: rows.filter((r) => r.status === 'PENDING').length,
        otherStatusMembers: rows.filter(
          (r) => r.status !== 'ACTIVE' && r.status !== 'PENDING',
        ).length,
        totalActiveEnrollments: rows.reduce((sum, r) => sum + r.activePlanCount, 0),
        totalApprovedPaymentsPaise: rows.reduce((sum, r) => sum + r.totalApprovedPaymentsPaise, 0),
        totalPendingPaymentsPaise: rows.reduce((sum, r) => sum + r.totalPendingPaymentsPaise, 0),
      };

      if (format === 'csv') {
        const csv = toCsv(
          [
            'Member ID',
            'Full Name',
            'Mobile',
            'Email',
            'Town / City',
            'Status',
            'Referral Code',
            'Active Plans',
            'Pending Plan Requests',
            'Approved Payments (INR)',
            'Pending Payments (INR)',
            'Registered Date (IST)',
          ],
          rows.map((r) => [
            r.memberCode,
            r.fullName,
            r.mobile,
            r.email,
            r.townCity,
            r.status,
            r.referralCode,
            r.activePlanCount,
            r.pendingPlanCount,
            paiseToRupeesDecimal(r.totalApprovedPaymentsPaise),
            paiseToRupeesDecimal(r.totalPendingPaymentsPaise),
            toIstDateKey(r.registeredAt),
          ]),
        );
        sendCsv('magizh-chit-members-report.csv', csv, rows.length);
        return;
      }

      res.status(200).json({
        reportType: 'members',
        generatedAt: new Date().toISOString(),
        summary,
        rows,
        planOptions,
      });
      return;
    }

    if (reportType === 'payments') {
      const ledgerBySubmissionId = new Map(
        store.data.paymentLedger.map((l) => [l.paymentSubmissionId, l]),
      );

      const rows: PaymentReportRow[] = store.data.paymentSubmissions
        .map((sub) => {
          const profile = profileByUserId.get(sub.memberId);
          const enrollment = enrollmentById.get(sub.enrollmentId);
          const ledger = ledgerBySubmissionId.get(sub.id);
          const planId = ledger?.planId ?? enrollment?.planId ?? '';

          if (planFilter && planId !== planFilter) return null;
          if (statusFilter && sub.status !== statusFilter) return null;
          if (!isWithinDateRange(sub.submittedAt, fromDate || undefined, toDate || undefined)) {
            return null;
          }

          const memberCode = profile?.memberCode ?? sub.memberId;
          const memberName = profile?.fullName ?? 'Unknown Member';
          const enrollmentCode = enrollment?.enrollmentCode ?? sub.enrollmentId;

          if (searchLower) {
            const hay = `${memberCode} ${memberName} ${sub.planName} ${enrollmentCode} ${sub.utrNumber}`.toLowerCase();
            if (!hay.includes(searchLower)) return null;
          }

          return {
            submissionId: sub.id,
            ledgerId: ledger?.id ?? null,
            memberCode,
            memberName,
            planId,
            planName: sub.planName,
            enrollmentCode,
            installmentMonth: sub.installmentMonth,
            submittedAmountPaise: sub.submittedAmountPaise,
            approvedAmountPaise: ledger?.amountPaise ?? sub.approvedAmountPaise,
            utrNumber: sub.utrNumber,
            status: sub.status,
            submittedAt: sub.submittedAt,
            reviewedAt: sub.reviewedAt,
            adminRemarks: sub.adminRemarks,
          } satisfies PaymentReportRow;
        })
        .filter((r): r is PaymentReportRow => r !== null)
        .sort((a, b) => Date.parse(b.submittedAt) - Date.parse(a.submittedAt));

      const summary: PaymentReportSummary = {
        totalSubmissions: rows.length,
        approvedCount: rows.filter((r) => r.status === 'APPROVED').length,
        pendingCount: rows.filter((r) => r.status === 'PENDING').length,
        rejectedCount: rows.filter((r) => r.status === 'REJECTED').length,
        totalApprovedLedgerPaise: rows
          .filter((r) => r.status === 'APPROVED' && r.ledgerId !== null)
          .reduce((sum, r) => sum + (r.approvedAmountPaise ?? 0), 0),
        totalPendingSubmissionsPaise: rows
          .filter((r) => r.status === 'PENDING')
          .reduce((sum, r) => sum + r.submittedAmountPaise, 0),
        totalRejectedSubmissionsPaise: rows
          .filter((r) => r.status === 'REJECTED')
          .reduce((sum, r) => sum + r.submittedAmountPaise, 0),
      };

      if (format === 'csv') {
        const csv = toCsv(
          [
            'Submission ID',
            'Ledger ID',
            'Member ID',
            'Member Name',
            'Plan',
            'Enrollment Code',
            'Month',
            'Submitted Amount (INR)',
            'Approved Ledger Amount (INR)',
            'UTR',
            'Status',
            'Submitted Date (IST)',
            'Reviewed Date (IST)',
            'Admin Remarks',
          ],
          rows.map((r) => [
            r.submissionId,
            r.ledgerId ?? '',
            r.memberCode,
            r.memberName,
            r.planName,
            r.enrollmentCode,
            r.installmentMonth,
            paiseToRupeesDecimal(r.submittedAmountPaise),
            paiseToRupeesDecimal(r.approvedAmountPaise),
            r.utrNumber,
            r.status,
            toIstDateKey(r.submittedAt),
            r.reviewedAt ? toIstDateKey(r.reviewedAt) : '',
            r.adminRemarks ?? '',
          ]),
        );
        sendCsv('magizh-chit-payments-report.csv', csv, rows.length);
        return;
      }

      res.status(200).json({
        reportType: 'payments',
        generatedAt: new Date().toISOString(),
        summary,
        rows,
        planOptions,
      });
      return;
    }

    if (reportType === 'referrals') {
      const rows: ReferralReportRow[] = store.data.referralRelationships
        .map((rel) => {
          const referrer = profileByUserId.get(rel.referrerMemberId);
          const referred = profileByUserId.get(rel.referredMemberId);
          const referredUser = userById.get(rel.referredMemberId);
          if (!referrer || !referred || !referredUser) return null;

          const referredEnrollments = store.data.enrollments.filter(
            (e) => e.memberId === rel.referredMemberId,
          );
          if (planFilter && !referredEnrollments.some((e) => e.planId === planFilter)) {
            return null;
          }
          if (statusFilter && referredUser.status !== statusFilter) return null;
          if (!isWithinDateRange(rel.lockedAt, fromDate || undefined, toDate || undefined)) {
            return null;
          }

          if (searchLower) {
            const hay = `${referrer.memberCode} ${referrer.fullName} ${referred.memberCode} ${referred.fullName}`.toLowerCase();
            if (!hay.includes(searchLower)) return null;
          }

          const approvedPayments = store.data.paymentLedger.filter(
            (l) => l.memberId === rel.referredMemberId && (!planFilter || l.planId === planFilter),
          );
          const commissions = store.data.commissionLedger.filter(
            (c) =>
              c.payingMemberId === rel.referredMemberId &&
              c.referringMemberId === rel.referrerMemberId &&
              (!planFilter || c.planId === planFilter),
          );

          return {
            relationshipId: rel.id,
            referrerMemberCode: referrer.memberCode,
            referrerName: referrer.fullName,
            referredMemberCode: referred.memberCode,
            referredName: referred.fullName,
            referredStatus: referredUser.status,
            referredActivePlans: referredEnrollments.filter(
              (e) => e.status === 'ACTIVE' && (!planFilter || e.planId === planFilter),
            ).length,
            approvedPaymentsCount: approvedPayments.length,
            totalApprovedPaymentPaise: approvedPayments.reduce((sum, l) => sum + l.amountPaise, 0),
            totalCommissionEarnedPaise: commissions.reduce((sum, c) => sum + c.commissionPaise, 0),
            lockedAt: rel.lockedAt,
          } satisfies ReferralReportRow;
        })
        .filter((r): r is ReferralReportRow => r !== null)
        .sort((a, b) => Date.parse(b.lockedAt) - Date.parse(a.lockedAt));

      const summary: ReferralReportSummary = {
        totalRelationships: rows.length,
        activeReferredMembers: rows.filter((r) => r.referredStatus === 'ACTIVE').length,
        pendingReferredMembers: rows.filter((r) => r.referredStatus === 'PENDING').length,
        totalQualifyingPayments: rows.reduce((sum, r) => sum + r.approvedPaymentsCount, 0),
        totalCommissionEarnedPaise: rows.reduce((sum, r) => sum + r.totalCommissionEarnedPaise, 0),
      };

      if (format === 'csv') {
        const csv = toCsv(
          [
            'Relationship ID',
            'Referrer Member ID',
            'Referrer Name',
            'Referred Member ID',
            'Referred Name',
            'Referred Status',
            'Active Plans',
            'Approved Payments Count',
            'Approved Payments Total (INR)',
            'Commission Earned (INR)',
            'Linked Date (IST)',
          ],
          rows.map((r) => [
            r.relationshipId,
            r.referrerMemberCode,
            r.referrerName,
            r.referredMemberCode,
            r.referredName,
            r.referredStatus,
            r.referredActivePlans,
            r.approvedPaymentsCount,
            paiseToRupeesDecimal(r.totalApprovedPaymentPaise),
            paiseToRupeesDecimal(r.totalCommissionEarnedPaise),
            toIstDateKey(r.lockedAt),
          ]),
        );
        sendCsv('magizh-chit-referrals-report.csv', csv, rows.length);
        return;
      }

      res.status(200).json({
        reportType: 'referrals',
        generatedAt: new Date().toISOString(),
        summary,
        rows,
        planOptions,
      });
      return;
    }

    // Commissions report (reconciled directly against immutable commissionLedger + leaderAdjustments)
    const rows: CommissionReportRow[] = store.data.commissionLedger
      .map((entry) => {
        const paying = profileByUserId.get(entry.payingMemberId);
        const referring = profileByUserId.get(entry.referringMemberId);
        const plan = planById.get(entry.planId);

        if (planFilter && entry.planId !== planFilter) return null;
        if (statusFilter) {
          if (statusFilter === 'ELIGIBLE' && !entry.cutoffEligible) return null;
          if (statusFilter === 'POST_CUTOFF' && entry.cutoffEligible) return null;
          if (
            statusFilter !== 'ELIGIBLE' &&
            statusFilter !== 'POST_CUTOFF' &&
            entry.adjustmentStatus !== statusFilter
          ) {
            return null;
          }
        }
        if (!isWithinDateRange(entry.calculatedAt, fromDate || undefined, toDate || undefined)) {
          return null;
        }

        const payingCode = paying?.memberCode ?? entry.payingMemberId;
        const payingName = paying?.fullName ?? 'Unknown Member';
        const referringCode = referring?.memberCode ?? entry.referringMemberId;
        const referringName = referring?.fullName ?? 'Unknown Leader';
        const planName = plan?.name ?? entry.planId;

        if (searchLower) {
          const hay = `${payingCode} ${payingName} ${referringCode} ${referringName} ${planName} ${entry.paymentLedgerId}`.toLowerCase();
          if (!hay.includes(searchLower)) return null;
        }

        return {
          commissionId: entry.id,
          paymentLedgerId: entry.paymentLedgerId,
          payingMemberCode: payingCode,
          payingMemberName: payingName,
          referringMemberCode: referringCode,
          referringMemberName: referringName,
          planId: entry.planId,
          planName,
          paymentMonth: entry.paymentMonth,
          eligiblePaymentSeqNo: entry.eligiblePaymentSeqNo,
          approvedPaymentPaise: entry.approvedPaymentPaise,
          commissionRateBps: entry.commissionRateBps,
          commissionPaise: entry.commissionPaise,
          cutoffEligible: entry.cutoffEligible,
          cutoffEvaluatedDateIst: entry.cutoffEvaluatedDateIst,
          adjustmentStatus: entry.adjustmentStatus,
          approvalStatus: entry.approvalStatus,
          calculatedAt: entry.calculatedAt,
        } satisfies CommissionReportRow;
      })
      .filter((r): r is CommissionReportRow => r !== null)
      .sort((a, b) => Date.parse(b.calculatedAt) - Date.parse(a.calculatedAt));

    const matchedCommissionIds = new Set(rows.map((r) => r.commissionId));
    const totalHeldSurplusPaise = store.data.leaderAdjustments
      .filter((adj) => adj.commissionIds.some((id) => matchedCommissionIds.has(id)))
      .reduce((sum, adj) => sum + adj.surplusHeldPaise, 0);

    const summary: CommissionReportSummary = {
      totalEntries: rows.length,
      eligibleEntries: rows.filter((r) => r.cutoffEligible).length,
      postCutoffZeroEntries: rows.filter((r) => !r.cutoffEligible).length,
      totalApprovedCommissionPaise: rows.reduce((sum, r) => sum + r.commissionPaise, 0),
      adjustedCommissionPaise: rows
        .filter((r) => r.adjustmentStatus === 'APPLIED_TO_SAME_MONTH_INSTALLMENT')
        .reduce((sum, r) => sum + r.commissionPaise, 0),
      pendingCommissionPaise: rows
        .filter((r) => r.adjustmentStatus === 'PENDING')
        .reduce((sum, r) => sum + r.commissionPaise, 0),
      totalHeldSurplusPaise,
    };

    if (format === 'csv') {
      const csv = toCsv(
        [
          'Commission ID',
          'Payment Ledger ID',
          'Referring Member ID',
          'Referring Member Name',
          'Paying Member ID',
          'Paying Member Name',
          'Plan',
          'Payment Month',
          'Eligible Sequence #',
          'Approved Payment (INR)',
          'Rate (%)',
          'Commission (INR)',
          '15th IST Cut-Off Eligible',
          'Cut-Off Date (IST)',
          'Adjustment Status',
          'Calculated Date (IST)',
        ],
        rows.map((r) => [
          r.commissionId,
          r.paymentLedgerId,
          r.referringMemberCode,
          r.referringMemberName,
          r.payingMemberCode,
          r.payingMemberName,
          r.planName,
          r.paymentMonth,
          r.eligiblePaymentSeqNo,
          paiseToRupeesDecimal(r.approvedPaymentPaise),
          (r.commissionRateBps / 100).toFixed(2),
          paiseToRupeesDecimal(r.commissionPaise),
          r.cutoffEligible ? 'YES' : 'NO (0% Post-15th)',
          r.cutoffEvaluatedDateIst,
          r.adjustmentStatus,
          toIstDateKey(r.calculatedAt),
        ]),
      );
      sendCsv('magizh-chit-commissions-report.csv', csv, rows.length);
      return;
    }

    res.status(200).json({
      reportType: 'commissions',
      generatedAt: new Date().toISOString(),
      summary,
      rows,
      planOptions,
      reconciliationNote: `Reconciled directly from ${rows.length} immutable commission ledger entries (${formatINRFromPaise(summary.totalApprovedCommissionPaise)} total).`,
    });
  });

  return router;
}
