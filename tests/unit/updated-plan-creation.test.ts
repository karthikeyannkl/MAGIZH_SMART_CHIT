import { describe, expect, it } from 'vitest';
import {
  adminUpsertPlanSchema,
  computeFlatPlanReferralCommission,
  computeMemberEffectiveInstallmentPaise,
  rupeesToPaise,
} from '../../shared/src/index.js';
import { createInitialPreviewDemoState } from '../../client/src/preview/previewDemoData.js';
import {
  approvePreviewPaymentInState,
  getEffectiveMemberSchedule,
} from '../../client/src/preview/previewDemoInterceptor.js';

describe('Updated Plan Creation — Additional Bidding Amount & Per-Plan Flat 2% Referral Commission', () => {
  it('1 & 2 & 3. Additional Bidding Amount ON/OFF, next-month auto addition for prize winner only, and isolation for other members', () => {
    // OFF: regular ₹5,000 even after prize allocated in Month 2
    expect(
      computeMemberEffectiveInstallmentPaise({
        regularInstallmentPaise: rupeesToPaise(5000),
        monthNumber: 3,
        additionalBiddingEnabled: false,
        additionalBiddingAmountPaise: rupeesToPaise(1000),
        memberAllocatedMonth: 2,
      }),
    ).toBe(rupeesToPaise(5000));

    // ON (+₹1,000): before/at prize month -> ₹5,000; next month onwards -> ₹6,000
    expect(
      computeMemberEffectiveInstallmentPaise({
        regularInstallmentPaise: rupeesToPaise(5000),
        monthNumber: 1,
        additionalBiddingEnabled: true,
        additionalBiddingAmountPaise: rupeesToPaise(1000),
        memberAllocatedMonth: 2,
      }),
    ).toBe(rupeesToPaise(5000));

    expect(
      computeMemberEffectiveInstallmentPaise({
        regularInstallmentPaise: rupeesToPaise(5000),
        monthNumber: 2,
        additionalBiddingEnabled: true,
        additionalBiddingAmountPaise: rupeesToPaise(1000),
        memberAllocatedMonth: 2,
      }),
    ).toBe(rupeesToPaise(5000));

    expect(
      computeMemberEffectiveInstallmentPaise({
        regularInstallmentPaise: rupeesToPaise(5000),
        monthNumber: 3,
        additionalBiddingEnabled: true,
        additionalBiddingAmountPaise: rupeesToPaise(1000),
        memberAllocatedMonth: 2,
      }),
    ).toBe(rupeesToPaise(6000));

    // Preview state verification:
    // Pongal 10M has Additional Bidding ON (+₹1,000).
    // MG000001 (demo_enr_1) received Seat #1 in Month 2 -> Month 1 & 2 = ₹5,000; Month 3 = ₹6,000.
    // MG000002 (demo_enr_4) is in the EXACT SAME plan with NO prize allocation -> Month 3 stays ₹5,000!
    const state = createInitialPreviewDemoState();
    const winnerSchedule = getEffectiveMemberSchedule(state, 'demo_enr_1');
    const otherMemberSchedule = getEffectiveMemberSchedule(state, 'demo_enr_4');

    expect(winnerSchedule.find((r) => r.monthNumber === 1)!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(winnerSchedule.find((r) => r.monthNumber === 2)!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(winnerSchedule.find((r) => r.monthNumber === 3)!.installmentPaise).toBe(rupeesToPaise(6000));
    expect(winnerSchedule.find((r) => r.monthNumber === 4)!.installmentPaise).toBe(rupeesToPaise(6000));

    // Other member in the exact same plan is completely unaffected
    expect(otherMemberSchedule.find((r) => r.monthNumber === 1)!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(otherMemberSchedule.find((r) => r.monthNumber === 2)!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(otherMemberSchedule.find((r) => r.monthNumber === 3)!.installmentPaise).toBe(rupeesToPaise(5000));
    expect(otherMemberSchedule.find((r) => r.monthNumber === 4)!.installmentPaise).toBe(rupeesToPaise(5000));

    // Toggle Additional Bidding OFF on Pongal 10M -> winner reverts to regular ₹5,000
    state.plans.find((p) => p.id === 'demo_plan_pongal')!.additionalBiddingEnabled = false;
    const winnerAfterOff = getEffectiveMemberSchedule(state, 'demo_enr_1');
    expect(winnerAfterOff.find((r) => r.monthNumber === 3)!.installmentPaise).toBe(rupeesToPaise(5000));
  });

  it('4 & 5 & 6. Per-plan Referral ON/OFF, flat 2% calculation (₹5,000->₹100, ₹6,000->₹120, ₹3,000->₹60), and Admin Cut-off Day before/after', () => {
    // OFF -> ₹0 even when approved before cut-off
    expect(
      computeFlatPlanReferralCommission({
        referralCommissionEnabled: false,
        approvedPaymentPaise: rupeesToPaise(5000),
        cutoffDay: 15,
        approvalDayOfMonthIst: 10,
      }),
    ).toEqual({ eligible: false, rateBps: 0, commissionPaise: 0 });

    // ON + on/before cut-off -> flat 2% on actual approved payment (no Level 1/2/3 split)
    expect(
      computeFlatPlanReferralCommission({
        referralCommissionEnabled: true,
        approvedPaymentPaise: rupeesToPaise(5000),
        cutoffDay: 15,
        approvalDayOfMonthIst: 15,
      }),
    ).toEqual({ eligible: true, rateBps: 200, commissionPaise: rupeesToPaise(100) });

    expect(
      computeFlatPlanReferralCommission({
        referralCommissionEnabled: true,
        approvedPaymentPaise: rupeesToPaise(6000),
        cutoffDay: 10,
        approvalDayOfMonthIst: 10,
      }),
    ).toEqual({ eligible: true, rateBps: 200, commissionPaise: rupeesToPaise(120) });

    expect(
      computeFlatPlanReferralCommission({
        referralCommissionEnabled: true,
        approvedPaymentPaise: rupeesToPaise(3000),
        cutoffDay: 12,
        approvalDayOfMonthIst: 5,
      }),
    ).toEqual({ eligible: true, rateBps: 200, commissionPaise: rupeesToPaise(60) });

    // Past Admin's custom cut-off day -> ₹0 commission for that month
    expect(
      computeFlatPlanReferralCommission({
        referralCommissionEnabled: true,
        approvedPaymentPaise: rupeesToPaise(5000),
        cutoffDay: 10,
        approvalDayOfMonthIst: 11,
      }),
    ).toEqual({ eligible: false, rateBps: 0, commissionPaise: 0 });
  });

  it('7. Atomic/Idempotent payment approval prevents duplicate commissions, blocks rejected payments, and respects per-plan Referral ON/OFF & cut-off', () => {
    const state = createInitialPreviewDemoState();
    const initialLedgerCount = state.commissions.length;
    const oldCommissionSnapshot = JSON.stringify(state.commissions[0]);

    // Case A: Approve pending referred payment demo_pay_3 (₹5,000 on Pongal 10M, Referral ON, cut-off 15) on Dec 14 IST -> flat 2% = ₹100
    const firstApprove = approvePreviewPaymentInState(state, 'demo_pay_3', {
      approvedAmountRupees: 5000,
      approvalIso: '2026-12-14T08:00:00.000Z',
    });
    expect(firstApprove.ok).toBe(true);
    expect(firstApprove.idempotentReplay).toBe(false);
    expect(firstApprove.commissionRecord?.commissionRateBps).toBe(200);
    expect(firstApprove.commissionRecord?.commissionPaise).toBe(rupeesToPaise(100));
    expect(state.commissions.length).toBe(initialLedgerCount + 1);

    // Replay approval on the exact same payment -> ZERO duplicate commission created
    const replayApprove = approvePreviewPaymentInState(state, 'demo_pay_3', {
      approvedAmountRupees: 5000,
      approvalIso: '2026-12-14T09:00:00.000Z',
    });
    expect(replayApprove.ok).toBe(true);
    expect(replayApprove.idempotentReplay).toBe(true);
    expect(state.commissions.length).toBe(initialLedgerCount + 1);

    // Case B: Payment approved AFTER cut-off (Dec 16 IST > day 15) -> 0% commission
    state.payments.push({
      id: 'demo_pay_late',
      enrollmentId: 'demo_enr_4',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      installmentMonth: 2,
      submittedAmountPaise: rupeesToPaise(5000),
      utrNumber: 'DEMOLATE16001',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-12-16T06:00:00.000Z',
      status: 'PENDING',
      approvedAmountPaise: null,
      adminRemarks: null,
      reviewedAt: null,
      ledgerId: null,
    });
    const lateApprove = approvePreviewPaymentInState(state, 'demo_pay_late', {
      approvedAmountRupees: 5000,
      approvalIso: '2026-12-16T08:00:00.000Z',
    });
    expect(lateApprove.ok).toBe(true);
    expect(lateApprove.commissionRecord?.cutoffEligible).toBe(false);
    expect(lateApprove.commissionRecord?.commissionPaise).toBe(0);

    // Case C: Plan with Referral OFF -> ZERO commission record generated
    state.plans.find((p) => p.id === 'demo_plan_pongal')!.referralCommissionEnabled = false;
    const countBeforeOff = state.commissions.length;
    state.payments.push({
      id: 'demo_pay_ref_off',
      enrollmentId: 'demo_enr_4',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      installmentMonth: 3,
      submittedAmountPaise: rupeesToPaise(6000),
      utrNumber: 'DEMOREFOFF001',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-12-05T06:00:00.000Z',
      status: 'PENDING',
      approvedAmountPaise: null,
      adminRemarks: null,
      reviewedAt: null,
      ledgerId: null,
    });
    const offApprove = approvePreviewPaymentInState(state, 'demo_pay_ref_off', {
      approvedAmountRupees: 6000,
      approvalIso: '2026-12-05T08:00:00.000Z',
    });
    expect(offApprove.ok).toBe(true);
    expect(offApprove.commissionRecord).toBeNull();
    expect(state.commissions.length).toBe(countBeforeOff);

    // Case D: Rejected payment cannot be approved or generate commission
    state.payments.push({
      id: 'demo_pay_rejected',
      enrollmentId: 'demo_enr_4',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_special',
      planName: 'Special Family Savings Chit (12 Months)',
      installmentMonth: 2,
      submittedAmountPaise: rupeesToPaise(6600),
      utrNumber: 'DEMOREJ0001',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-12-05T06:00:00.000Z',
      status: 'REJECTED',
      approvedAmountPaise: null,
      adminRemarks: 'Mismatch',
      reviewedAt: '2026-12-05T07:00:00.000Z',
      ledgerId: null,
    });
    const rejectedRes = approvePreviewPaymentInState(state, 'demo_pay_rejected');
    expect(rejectedRes.ok).toBe(false);
    expect(rejectedRes.statusCode).toBe(409);

    // Historical ledger record preserved untouched
    expect(JSON.stringify(state.commissions[state.commissions.length - 1])).toBe(
      oldCommissionSnapshot,
    );
  });

  it('validates Additional Bidding Amount > 0 when toggle is ON in adminUpsertPlanSchema', () => {
    const basePlan = {
      name: 'Test Bidding Plan',
      planCode: 'TEST-BID-10',
      category: 'Test',
      shortDescription: 'Short summary for bidding validation check.',
      fullDescription: 'Full description for additional bidding schema validation.',
      maxSeats: 20,
      startDateLabel: 'Jan 2027',
      endDateLabel: 'Oct 2027',
      upiId: 'magizhchit@upi',
      status: 'DRAFT' as const,
      applicableFees: 'None',
      paymentDeadlines: '15th of month',
      termsAndConditions: ['Sample term one'],
      monthlySchedules: [
        {
          monthNumber: 1,
          installmentRupees: 5000,
          prizeRupees: 50000,
          dueDateLabel: 'Month 1',
          isActive: true,
        },
      ],
    };

    const invalidOn = adminUpsertPlanSchema.safeParse({
      ...basePlan,
      additionalBiddingEnabled: true,
      additionalBiddingAmountRupees: 0,
    });
    expect(invalidOn.success).toBe(false);

    const validOn = adminUpsertPlanSchema.safeParse({
      ...basePlan,
      additionalBiddingEnabled: true,
      additionalBiddingAmountRupees: 1000,
      referralCommissionEnabled: true,
      referralCommissionRatePercent: 2,
      referralCutoffDay: 12,
    });
    expect(validOn.success).toBe(true);
  });
});
