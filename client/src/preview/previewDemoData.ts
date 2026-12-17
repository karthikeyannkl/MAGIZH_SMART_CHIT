import {
  computeScheduleTotals,
  rupeesToPaise,
  type AccountStatus,
  type AdminAuditLogView,
  type AdminPlanVersionView,
  type AdminPlanView,
  type AdminSettingsView,
  type AllocationRecordView,
  type AllocationRequestView,
  type ApprovalStatus,
  type CommissionPolicySnapshot,
  type EnrollmentStatus,
  type LeaderAdjustmentView,
  type MemberSupportTicketView,
  type PublicMonthlyScheduleRow,
  type ReferralCommissionLedgerView,
} from '@magizh/shared';

/**
 * PREVIEW / DEMO DATA ONLY — strictly loaded when import.meta.env.MODE === 'preview'.
 * Zero real member records, zero passwords, zero backend calls, zero production impact.
 */

export const PREVIEW_STATE_STORAGE_KEY = 'magizh_preview_demo_state_v2';
export const PREVIEW_ADMIN_SESSION_KEY = 'magizh_preview_demo_admin_session';
export const PREVIEW_MEMBER_SESSION_KEY = 'magizh_preview_demo_member_session';

export interface DemoMember {
  userId: string;
  memberCode: string;
  referralCode: string;
  fullName: string;
  mobile: string;
  email: string;
  townCity: string;
  status: AccountStatus;
  createdAt: string;
  bankAccountHolder: string | null;
  bankName: string | null;
  accountNumberMasked: string | null;
  ifscCode: string | null;
  upiId: string | null;
  bankUpdatedAt: string | null;
}

export interface DemoActivationRequest {
  id: string;
  memberId: string;
  planId: string;
  planSlug: string;
  planCode: string;
  planName: string;
  planVersionNumber: number;
  durationMonths: number;
  submittedReferralCode: string | null;
  status: ApprovalStatus;
  adminNote: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface DemoEnrollment {
  id: string;
  memberId: string;
  planId: string;
  planSlug: string;
  planCode: string;
  planName: string;
  planVersionNumber: number;
  durationMonths: number;
  enrollmentCode: string;
  status: EnrollmentStatus;
  activatedAt: string;
}

export interface DemoReferralRelationship {
  id: string;
  referredMemberId: string;
  referrerMemberId: string;
  lockedAt: string;
}

export interface DemoPaymentSubmission {
  id: string;
  enrollmentId: string;
  memberId: string;
  planId: string;
  planName: string;
  installmentMonth: number;
  submittedAmountPaise: number;
  utrNumber: string;
  proofMimeType: string;
  submittedAt: string;
  status: ApprovalStatus;
  approvedAmountPaise: number | null;
  adminRemarks: string | null;
  reviewedAt: string | null;
  ledgerId: string | null;
}

export interface DemoNotification {
  id: string;
  userId: string;
  category: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface PreviewDemoState {
  plans: AdminPlanView[];
  members: DemoMember[];
  activationRequests: DemoActivationRequest[];
  enrollments: DemoEnrollment[];
  referrals: DemoReferralRelationship[];
  payments: DemoPaymentSubmission[];
  commissions: ReferralCommissionLedgerView[];
  leaderAdjustments: LeaderAdjustmentView[];
  allocationRequests: AllocationRequestView[];
  allocationRecords: AllocationRecordView[];
  notifications: DemoNotification[];
  supportTickets: MemberSupportTicketView[];
  auditLogs: AdminAuditLogView[];
  settings: AdminSettingsView;
  policy: CommissionPolicySnapshot;
}

function buildVersion(
  versionNumber: number,
  changeReason: string,
  createdAt: string,
  schedules: PublicMonthlyScheduleRow[],
): AdminPlanVersionView {
  const totals = computeScheduleTotals(schedules);
  return {
    versionNumber,
    changeReason,
    createdByAdminId: 'demo_admin_1',
    createdAt,
    monthCount: totals.monthCount,
    minInstallmentPaise: totals.minInstallmentPaise,
    maxInstallmentPaise: totals.maxInstallmentPaise,
    totalContributionPaise: totals.totalContributionPaise,
    totalPrizeSchedulePaise: totals.totalPrizeSchedulePaise,
    monthlySchedules: schedules,
  };
}

export function createInitialPreviewDemoState(): PreviewDemoState {
  const pongalSchedules: PublicMonthlyScheduleRow[] = Array.from({ length: 10 }, (_, idx) => {
    const m = idx + 1;
    const inst = m <= 4 ? 5000 : m <= 8 ? 5500 : 6000;
    const prize = 50000 + idx * 1400;
    return {
      monthNumber: m,
      installmentPaise: rupeesToPaise(inst),
      prizePaise: rupeesToPaise(prize),
      dueDateLabel: `15th of Month ${m}`,
      specialBenefit: m === 10 ? 'Completion maturity bonus (sample)' : null,
      description: `Sample Month ${m} scheduled contribution`,
      isActive: true,
    };
  });

  const specialSchedules: PublicMonthlyScheduleRow[] = Array.from({ length: 12 }, (_, idx) => {
    const m = idx + 1;
    const inst = 6600;
    const prize = 75000 + idx * 1500;
    return {
      monthNumber: m,
      installmentPaise: rupeesToPaise(inst),
      prizePaise: rupeesToPaise(prize),
      dueDateLabel: `15th of Month ${m}`,
      specialBenefit: m === 6 ? 'Mid-term festive highlight (sample)' : null,
      description: `Sample Month ${m} installment`,
      isActive: true,
    };
  });

  const diwaliSchedules: PublicMonthlyScheduleRow[] = Array.from({ length: 15 }, (_, idx) => {
    const m = idx + 1;
    return {
      monthNumber: m,
      installmentPaise: rupeesToPaise(4000),
      prizePaise: rupeesToPaise(58000 + idx * 800),
      dueDateLabel: `15th of Month ${m}`,
      specialBenefit: null,
      description: `Draft Month ${m} installment`,
      isActive: true,
    };
  });

  const pongalV1 = buildVersion(1, 'Initial published preview schedule', '2026-10-01T09:00:00.000Z', pongalSchedules);
  const specialV1 = buildVersion(1, 'Initial published preview schedule', '2026-10-15T09:00:00.000Z', specialSchedules);
  const diwaliV1 = buildVersion(1, 'Initial draft preview schedule', '2026-12-01T09:00:00.000Z', diwaliSchedules);

  const plans: AdminPlanView[] = [
    {
      id: 'demo_plan_pongal',
      planCode: 'PONGAL-10M',
      slug: 'pongal-savings-chit-10m',
      name: 'Pongal Smart Savings Chit (10 Months)',
      category: 'Seasonal Savings',
      shortDescription: 'Sample 10-month disciplined savings plan with transparent monthly prize schedule.',
      fullDescription:
        'PREVIEW / DEMO DATA: Transparent 10-month structured savings plan showcasing variable monthly installments, fixed prize schedule, and Admin-verified ledger tracking.',
      maxSeats: 25,
      startDateLabel: 'Jan 2027',
      endDateLabel: 'Oct 2027',
      upiId: 'magizhchit-demo@upi',
      status: 'PUBLISHED',
      activeVersionNumber: 1,
      enrolledCount: 2,
      applicableFees: 'Zero hidden fees. Standard administration terms apply as published.',
      paymentDeadlines: 'Monthly installments due on or before the 15th (IST).',
      additionalBiddingEnabled: true,
      additionalBiddingAmountPaise: rupeesToPaise(1000),
      referralCommissionEnabled: true,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      importantConditions: [
        'PREVIEW / DEMO DATA — illustrative values for visual & workflow inspection only.',
        'All monthly UPI payments require manual screenshot & UTR upload for Admin verification.',
      ],
      allocationAndSelectionRules: [
        'Members request monthly seat allocation strictly against published plan schedule.',
        'Admin reviews and approves requests based on plan terms and remaining seat capacity.',
      ],
      prizeEligibility: [
        'Active account with up-to-date approved monthly installments.',
        'One prize allocation per enrollment.',
      ],
      cancellationAndDefaultRules: [
        'Cancellations are reviewed by Admin under documented chit guidelines.',
      ],
      termsAndConditions: [
        'This is PREVIEW / DEMO DATA for UI inspection only — no real chit commitments apply.',
        'Published plan schedules are version-locked for enrolled members.',
      ],
      isIllustrativeDevCatalog: true,
      createdAt: '2026-10-01T09:00:00.000Z',
      updatedAt: '2026-10-01T09:00:00.000Z',
      activeVersion: pongalV1,
      versions: [pongalV1],
    },
    {
      id: 'demo_plan_special',
      planCode: 'SPECIAL-12M',
      slug: 'special-savings-chit-12m',
      name: 'Special Family Savings Chit (12 Months)',
      category: 'Family Savings',
      shortDescription: 'Sample 12-month ₹6,600/month plan demonstrating leader commission deduction (₹6,600 − ₹132 = ₹6,468).',
      fullDescription:
        'PREVIEW / DEMO DATA: 12-month flat ₹6,600 monthly installment plan illustrating confirmed 2%/3%/5% referral sequence deductions and separate Net Amount Due breakdowns.',
      maxSeats: 30,
      startDateLabel: 'Jan 2027',
      endDateLabel: 'Dec 2027',
      upiId: 'magizhchit-demo@upi',
      status: 'PUBLISHED',
      activeVersionNumber: 1,
      enrolledCount: 2,
      applicableFees: 'No hidden charges.',
      paymentDeadlines: '15th of every month (IST) cut-off for referral eligibility.',
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: true,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      importantConditions: [
        'PREVIEW / DEMO DATA — illustrative values only.',
        'Original Installment, Commission Deduction, and Net Amount Due are always displayed separately.',
      ],
      allocationAndSelectionRules: [
        'Explicit Admin review and permanent seat allocation record.',
      ],
      prizeEligibility: ['Active member with verified payment history.'],
      cancellationAndDefaultRules: ['Handled per published plan policy.'],
      termsAndConditions: [
        'PREVIEW / DEMO DATA only. No real financial transaction occurs in this preview.',
      ],
      isIllustrativeDevCatalog: true,
      createdAt: '2026-10-15T09:00:00.000Z',
      updatedAt: '2026-10-15T09:00:00.000Z',
      activeVersion: specialV1,
      versions: [specialV1],
    },
    {
      id: 'demo_plan_diwali',
      planCode: 'DIWALI-15M',
      slug: 'diwali-festival-chit-15m',
      name: 'Diwali Festival Chit (15 Months — Draft)',
      category: 'Festival Savings',
      shortDescription: 'Sample DRAFT plan visible only inside Admin Portal until published.',
      fullDescription:
        'PREVIEW / DEMO DATA: Draft 15-month plan demonstrating Admin Draft-to-Publish workflow and Dynamic Monthly Schedule Builder editing.',
      maxSeats: 40,
      startDateLabel: 'Mar 2027',
      endDateLabel: 'May 2028',
      upiId: 'magizhchit-demo@upi',
      status: 'DRAFT',
      activeVersionNumber: 1,
      enrolledCount: 0,
      applicableFees: 'Standard published schedule terms.',
      paymentDeadlines: '15th of each month (IST).',
      additionalBiddingEnabled: false,
      additionalBiddingAmountPaise: 0,
      referralCommissionEnabled: false,
      referralCommissionRateBps: 200,
      referralCutoffDay: 15,
      importantConditions: ['Draft plan — not publicly visible until published by Admin.'],
      allocationAndSelectionRules: ['Published seat allocation schedule applies after launch.'],
      prizeEligibility: ['Active enrolled members.'],
      cancellationAndDefaultRules: ['Standard plan rules apply.'],
      termsAndConditions: ['PREVIEW / DEMO DATA draft schedule.'],
      isIllustrativeDevCatalog: true,
      createdAt: '2026-12-01T09:00:00.000Z',
      updatedAt: '2026-12-01T09:00:00.000Z',
      activeVersion: diwaliV1,
      versions: [diwaliV1],
    },
  ];

  const members: DemoMember[] = [
    {
      userId: 'demo_usr_1',
      memberCode: 'MG000001',
      referralCode: 'MG000001',
      fullName: 'Karthik Sundar (Demo)',
      mobile: '9876500001',
      email: 'karthik.demo@example.com',
      townCity: 'Coimbatore',
      status: 'ACTIVE',
      createdAt: '2026-11-01T06:30:00.000Z',
      bankAccountHolder: 'Karthik Sundar',
      bankName: 'State Bank of India',
      accountNumberMasked: 'XXXXXXXX4821',
      ifscCode: 'SBIN0004123',
      upiId: 'karthik.demo@upi',
      bankUpdatedAt: '2026-11-05T10:00:00.000Z',
    },
    {
      userId: 'demo_usr_2',
      memberCode: 'MG000002',
      referralCode: 'MG000002',
      fullName: 'Divya Sri (Demo)',
      mobile: '9876500002',
      email: 'divya.demo@example.com',
      townCity: 'Erode',
      status: 'ACTIVE',
      createdAt: '2026-11-08T08:15:00.000Z',
      bankAccountHolder: 'Divya Sri',
      bankName: 'HDFC Bank',
      accountNumberMasked: 'XXXXXXXX9034',
      ifscCode: 'HDFC0001290',
      upiId: 'divya.demo@upi',
      bankUpdatedAt: '2026-11-10T09:00:00.000Z',
    },
    {
      userId: 'demo_usr_3',
      memberCode: 'MG000003',
      referralCode: 'MG000003',
      fullName: 'Aravind Kumar (Demo Pending)',
      mobile: '9876500003',
      email: 'aravind.demo@example.com',
      townCity: 'Salem',
      status: 'PENDING',
      createdAt: '2026-12-14T11:20:00.000Z',
      bankAccountHolder: null,
      bankName: null,
      accountNumberMasked: null,
      ifscCode: null,
      upiId: null,
      bankUpdatedAt: null,
    },
  ];

  const enrollments: DemoEnrollment[] = [
    {
      id: 'demo_enr_1',
      memberId: 'demo_usr_1',
      planId: 'demo_plan_pongal',
      planSlug: 'pongal-savings-chit-10m',
      planCode: 'PONGAL-10M',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      planVersionNumber: 1,
      durationMonths: 10,
      enrollmentCode: 'PONGAL-10M-E00001',
      status: 'ACTIVE',
      activatedAt: '2026-11-02T09:00:00.000Z',
    },
    {
      id: 'demo_enr_2',
      memberId: 'demo_usr_1',
      planId: 'demo_plan_special',
      planSlug: 'special-savings-chit-12m',
      planCode: 'SPECIAL-12M',
      planName: 'Special Family Savings Chit (12 Months)',
      planVersionNumber: 1,
      durationMonths: 12,
      enrollmentCode: 'SPECIAL-12M-E00002',
      status: 'ACTIVE',
      activatedAt: '2026-11-04T09:00:00.000Z',
    },
    {
      id: 'demo_enr_3',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_special',
      planSlug: 'special-savings-chit-12m',
      planCode: 'SPECIAL-12M',
      planName: 'Special Family Savings Chit (12 Months)',
      planVersionNumber: 1,
      durationMonths: 12,
      enrollmentCode: 'SPECIAL-12M-E00003',
      status: 'ACTIVE',
      activatedAt: '2026-11-09T09:00:00.000Z',
    },
    {
      id: 'demo_enr_4',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_pongal',
      planSlug: 'pongal-savings-chit-10m',
      planCode: 'PONGAL-10M',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      planVersionNumber: 1,
      durationMonths: 10,
      enrollmentCode: 'PONGAL-10M-E00004',
      status: 'ACTIVE',
      activatedAt: '2026-11-12T09:00:00.000Z',
    },
  ];

  const activationRequests: DemoActivationRequest[] = [
    {
      id: 'demo_req_1',
      memberId: 'demo_usr_3',
      planId: 'demo_plan_pongal',
      planSlug: 'pongal-savings-chit-10m',
      planCode: 'PONGAL-10M',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      planVersionNumber: 1,
      durationMonths: 10,
      submittedReferralCode: 'MG000001',
      status: 'PENDING',
      adminNote: null,
      reviewedAt: null,
      createdAt: '2026-12-14T11:20:00.000Z',
    },
    {
      id: 'demo_req_0',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_special',
      planSlug: 'special-savings-chit-12m',
      planCode: 'SPECIAL-12M',
      planName: 'Special Family Savings Chit (12 Months)',
      planVersionNumber: 1,
      durationMonths: 12,
      submittedReferralCode: 'MG000001',
      status: 'APPROVED',
      adminNote: 'Demo KYC & plan request verified.',
      reviewedAt: '2026-11-09T09:00:00.000Z',
      createdAt: '2026-11-08T08:15:00.000Z',
    },
  ];

  const referrals: DemoReferralRelationship[] = [
    {
      id: 'demo_ref_1',
      referredMemberId: 'demo_usr_2',
      referrerMemberId: 'demo_usr_1',
      lockedAt: '2026-11-09T09:00:00.000Z',
    },
  ];

  const payments: DemoPaymentSubmission[] = [
    {
      id: 'demo_pay_1',
      enrollmentId: 'demo_enr_1',
      memberId: 'demo_usr_1',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      installmentMonth: 1,
      submittedAmountPaise: rupeesToPaise(5000),
      utrNumber: 'DEMO431012345601',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-11-10T07:30:00.000Z',
      status: 'APPROVED',
      approvedAmountPaise: rupeesToPaise(5000),
      adminRemarks: 'Sample UPI receipt verified.',
      reviewedAt: '2026-11-10T09:00:00.000Z',
      ledgerId: 'demo_led_1',
    },
    {
      id: 'demo_pay_1b',
      enrollmentId: 'demo_enr_1',
      memberId: 'demo_usr_1',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      installmentMonth: 2,
      submittedAmountPaise: rupeesToPaise(5000),
      utrNumber: 'DEMO434012345612',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-12-10T07:30:00.000Z',
      status: 'APPROVED',
      approvedAmountPaise: rupeesToPaise(5000),
      adminRemarks: 'Month 2 installment verified (prize month — regular ₹5,000).',
      reviewedAt: '2026-12-10T09:00:00.000Z',
      ledgerId: 'demo_led_1b',
    },
    {
      id: 'demo_pay_2',
      enrollmentId: 'demo_enr_3',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_special',
      planName: 'Special Family Savings Chit (12 Months)',
      installmentMonth: 1,
      submittedAmountPaise: rupeesToPaise(6600),
      utrNumber: 'DEMO431298765402',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-12-12T06:45:00.000Z',
      status: 'APPROVED',
      approvedAmountPaise: rupeesToPaise(6600),
      adminRemarks: 'Verified within 15th IST cut-off (flat 2% referral commission triggered).',
      reviewedAt: '2026-12-12T09:15:00.000Z',
      ledgerId: 'demo_led_2',
    },
    {
      id: 'demo_pay_3',
      enrollmentId: 'demo_enr_4',
      memberId: 'demo_usr_2',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      installmentMonth: 1,
      submittedAmountPaise: rupeesToPaise(5000),
      utrNumber: 'DEMO434511223303',
      proofMimeType: 'image/svg+xml',
      submittedAt: '2026-12-14T10:15:00.000Z',
      status: 'PENDING',
      approvedAmountPaise: null,
      adminRemarks: null,
      reviewedAt: null,
      ledgerId: null,
    },
  ];

  const commissions: ReferralCommissionLedgerView[] = [
    {
      id: 'demo_com_1',
      paymentLedgerId: 'demo_led_2',
      paymentSubmissionId: 'demo_pay_2',
      payingMemberId: 'demo_usr_2',
      payingMemberCode: 'MG000002',
      payingMemberName: 'Divya Sri (Demo)',
      referringMemberId: 'demo_usr_1',
      referringMemberCode: 'MG000001',
      referringMemberName: 'Karthik Sundar (Demo)',
      planId: 'demo_plan_special',
      planName: 'Special Family Savings Chit (12 Months)',
      enrollmentCode: 'SPECIAL-12M-E00003',
      paymentMonth: 1,
      eligiblePaymentSeqNo: 1,
      approvedPaymentPaise: rupeesToPaise(6600),
      commissionRateBps: 200,
      commissionPaise: rupeesToPaise(132),
      cutoffEligible: true,
      cutoffEvaluatedDateIst: '2026-12-12 (IST)',
      adjustmentStatus: 'APPLIED_TO_SAME_MONTH_INSTALLMENT',
      approvalStatus: 'APPROVED',
      calculatedAt: '2026-12-12T09:15:00.000Z',
    },
  ];

  const leaderAdjustments: LeaderAdjustmentView[] = [
    {
      leaderMemberId: 'demo_usr_1',
      leaderEnrollmentId: 'demo_enr_2',
      leaderEnrollmentCode: 'SPECIAL-12M-E00002',
      leaderPlanName: 'Special Family Savings Chit (12 Months)',
      targetMonth: 1,
      originalInstallmentPaise: rupeesToPaise(6600),
      commissionDeductionPaise: rupeesToPaise(132),
      netAmountDuePaise: rupeesToPaise(6468),
      surplusHeldPaise: 0,
      updatedAt: '2026-12-12T09:15:00.000Z',
    },
  ];

  const allocationRequests: AllocationRequestView[] = [
    {
      id: 'demo_alloc_req_1',
      enrollmentId: 'demo_enr_1',
      enrollmentCode: 'PONGAL-10M-E00001',
      memberId: 'demo_usr_1',
      memberCode: 'MG000001',
      memberName: 'Karthik Sundar (Demo)',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      requestedMonth: 2,
      publishedPrizePaise: rupeesToPaise(51400),
      eligibilitySnapshot: {
        accountActive: true,
        enrollmentActive: true,
        approvedMonthsPaidCount: 1,
        totalApprovedPaidPaise: rupeesToPaise(5000),
        alreadyAllocated: false,
        planUsedSeats: 0,
        planMaxSeats: 25,
        hasAvailableSeatCapacity: true,
      },
      memberNote: 'Sample Month 2 seat request for UI inspection.',
      status: 'APPROVED',
      adminRemarks: 'Seat #1 allocated in demo preview.',
      reviewedAt: '2026-12-13T10:00:00.000Z',
      createdAt: '2026-12-12T14:00:00.000Z',
    },
    {
      id: 'demo_alloc_req_2',
      enrollmentId: 'demo_enr_3',
      enrollmentCode: 'SPECIAL-12M-E00003',
      memberId: 'demo_usr_2',
      memberCode: 'MG000002',
      memberName: 'Divya Sri (Demo)',
      planId: 'demo_plan_special',
      planName: 'Special Family Savings Chit (12 Months)',
      requestedMonth: 3,
      publishedPrizePaise: rupeesToPaise(78000),
      eligibilitySnapshot: {
        accountActive: true,
        enrollmentActive: true,
        approvedMonthsPaidCount: 1,
        totalApprovedPaidPaise: rupeesToPaise(6600),
        alreadyAllocated: false,
        planUsedSeats: 0,
        planMaxSeats: 30,
        hasAvailableSeatCapacity: true,
      },
      memberNote: 'Sample pending request for Admin review.',
      status: 'PENDING',
      adminRemarks: null,
      reviewedAt: null,
      createdAt: '2026-12-15T09:00:00.000Z',
    },
  ];

  const allocationRecords: AllocationRecordView[] = [
    {
      id: 'demo_alloc_rec_1',
      requestId: 'demo_alloc_req_1',
      enrollmentId: 'demo_enr_1',
      enrollmentCode: 'PONGAL-10M-E00001',
      memberId: 'demo_usr_1',
      memberCode: 'MG000001',
      memberName: 'Karthik Sundar (Demo)',
      planId: 'demo_plan_pongal',
      planName: 'Pongal Smart Savings Chit (10 Months)',
      seatNumber: 1,
      allocatedMonth: 2,
      prizePaise: rupeesToPaise(51400),
      approvedByAdminName: 'MAGIZH Preview Admin',
      allocatedAt: '2026-12-13T10:00:00.000Z',
    },
  ];

  const notifications: DemoNotification[] = [
    {
      id: 'demo_ntf_1',
      userId: 'demo_usr_1',
      category: 'REFERRAL',
      title: 'Referral Commission Applied (₹132)',
      body: 'PREVIEW DATA: Your 2% referral commission from MG000002 has been deducted from Month 1 of Special Family Savings Chit (₹6,600 − ₹132 = ₹6,468 net due).',
      readAt: null,
      createdAt: '2026-12-12T09:16:00.000Z',
    },
    {
      id: 'demo_ntf_2',
      userId: 'demo_usr_1',
      category: 'ALLOCATION',
      title: 'Seat / Prize Allocation Approved (Seat #1)',
      body: 'PREVIEW DATA: Month 2 seat allocation for Pongal Smart Savings Chit (₹51,400 published prize) was approved.',
      readAt: null,
      createdAt: '2026-12-13T10:05:00.000Z',
    },
    {
      id: 'demo_ntf_3',
      userId: 'demo_usr_1',
      category: 'PAYMENT',
      title: 'Month 1 Payment Verified',
      body: 'PREVIEW DATA: Your ₹5,000 installment (UTR DEMO431012345601) has been credited to your official ledger.',
      readAt: '2026-11-11T08:00:00.000Z',
      createdAt: '2026-11-10T09:05:00.000Z',
    },
  ];

  const supportTickets: MemberSupportTicketView[] = [
    {
      id: 'demo_sup_1',
      ticketCode: 'SUP-00001',
      category: 'PLAN_QUERY',
      subject: 'Sample inquiry about Month 2 due date',
      message: 'PREVIEW DATA: Confirming whether the 15th IST cut-off applies to Special 12M plan.',
      status: 'OPEN',
      createdAt: '2026-12-13T12:00:00.000Z',
    },
  ];

  const auditLogs: AdminAuditLogView[] = [
    {
      id: 'demo_aud_1',
      adminUserId: 'demo_admin_1',
      adminName: 'MAGIZH Preview Admin',
      action: 'SEAT_ALLOCATION_APPROVED',
      entityType: 'SeatAllocationRecord',
      entityId: 'demo_alloc_rec_1',
      oldValues: { status: 'PENDING' },
      newValues: { seatNumber: 1, prizePaise: 5140000 },
      reason: 'Sample seat allocation approved in preview mode.',
      ipAddress: 'preview-local',
      createdAt: '2026-12-13T10:00:00.000Z',
    },
    {
      id: 'demo_aud_2',
      adminUserId: 'demo_admin_1',
      adminName: 'MAGIZH Preview Admin',
      action: 'PAYMENT_APPROVED',
      entityType: 'PaymentSubmission',
      entityId: 'demo_pay_2',
      oldValues: { status: 'PENDING' },
      newValues: { approvedAmountPaise: 660000, commissionPaise: 13200 },
      reason: 'Sample payment approved within 15th IST cut-off.',
      ipAddress: 'preview-local',
      createdAt: '2026-12-12T09:15:00.000Z',
    },
  ];

  return {
    plans,
    members,
    activationRequests,
    enrollments,
    referrals,
    payments,
    commissions,
    leaderAdjustments,
    allocationRequests,
    allocationRecords,
    notifications,
    supportTickets,
    auditLogs,
    settings: {
      organizationName: 'MAGIZH SMART CHIT (Preview Demo)',
      defaultUpiId: 'magizhchit-demo@upi',
      supportEmail: 'chit-support@magizhgroups.in',
      officeHours: 'Monday – Saturday, 9:30 AM – 6:30 PM IST',
      updatedAt: '2026-12-01T09:00:00.000Z',
    },
    policy: {
      sequenceScope: 'PER_ENROLLMENT',
      cutoffDateBasis: 'SUBMISSION_DATE_IST',
      surplusPolicy: 'HOLD_FOR_ADMIN_REVIEW',
      multiPlanTarget: 'MATCHING_PLAN_THEN_OLDEST_ACTIVE',
      partialPaymentTrigger: 'FULL_MONTH_THRESHOLD_ONLY',
      confirmedTiers: {
        firstBps: 200,
        secondBps: 300,
        thirdAndSubsequentBps: 500,
        afterCutoffBps: 0,
        cutoffDay: 15,
      },
    },
  };
}

export function loadPreviewDemoState(): PreviewDemoState {
  try {
    const raw = sessionStorage.getItem(PREVIEW_STATE_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as PreviewDemoState;
    }
  } catch {
    // Fall back to fresh sample state
  }
  const fresh = createInitialPreviewDemoState();
  savePreviewDemoState(fresh);
  return fresh;
}

export function savePreviewDemoState(state: PreviewDemoState): void {
  try {
    sessionStorage.setItem(PREVIEW_STATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors in restricted preview tabs
  }
}

export function resetPreviewDemoState(): PreviewDemoState {
  const fresh = createInitialPreviewDemoState();
  savePreviewDemoState(fresh);
  return fresh;
}

export function buildSampleReceiptSvg(utr: string, amountText: string, planName: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="520" height="320" viewBox="0 0 520 320">
  <rect width="520" height="320" rx="16" fill="#F7F4EA" stroke="#0F6B4F" stroke-width="2"/>
  <rect x="0" y="0" width="520" height="68" rx="16" fill="#103D32"/>
  <text x="28" y="34" fill="#C9A45C" font-family="Inter, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1.5">PREVIEW / SAMPLE UPI RECEIPT</text>
  <text x="28" y="54" fill="#FFFFFF" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="700">MAGIZH SMART CHIT (DEMO PROOF)</text>
  <text x="28" y="114" fill="#64748B" font-family="Inter, Arial, sans-serif" font-size="12">Amount Paid (Sample)</text>
  <text x="28" y="144" fill="#0F6B4F" font-family="Inter, Arial, sans-serif" font-size="28" font-weight="700">${amountText}</text>
  <text x="28" y="186" fill="#64748B" font-family="Inter, Arial, sans-serif" font-size="12">UTR Reference</text>
  <text x="28" y="208" fill="#0F172A" font-family="monospace" font-size="16" font-weight="700">${utr}</text>
  <text x="28" y="246" fill="#64748B" font-family="Inter, Arial, sans-serif" font-size="12">Chit Plan</text>
  <text x="28" y="268" fill="#0F172A" font-family="Inter, Arial, sans-serif" font-size="14" font-weight="600">${planName}</text>
  <text x="28" y="302" fill="#C65B2A" font-family="Inter, Arial, sans-serif" font-size="11" font-weight="600">ILLUSTRATIVE SAMPLE IMAGE — NO REAL PAYMENT OCCURRED</text>
</svg>`;
}
