import { z } from 'zod';
import { PLAN_STATUSES, type PlanStatus } from './enums.js';

export interface PublicMonthlyScheduleRow {
  monthNumber: number;
  installmentPaise: number;
  prizePaise: number;
  dueDateLabel: string;
  specialBenefit: string | null;
  description: string | null;
  isActive: boolean;
}

export interface PublicPlanSummary {
  id: string;
  planCode: string;
  slug: string;
  name: string;
  category: string;
  shortDescription: string;
  durationMonths: number;
  maxSeats: number;
  minInstallmentPaise: number;
  maxInstallmentPaise: number;
  totalContributionPaise: number;
  minPrizePaise: number;
  maxPrizePaise: number;
  totalPrizeSchedulePaise: number;
  prizeScheduleSummary: string;
  importantConditions: string[];
  status: PlanStatus;
  versionNumber: number;
  isIllustrativeDevCatalog: boolean;
}

export interface PublicPlanDetail extends PublicPlanSummary {
  fullDescription: string;
  applicableFees: string;
  allocationAndSelectionRules: string[];
  paymentDeadlines: string;
  prizeEligibility: string[];
  cancellationAndDefaultRules: string[];
  termsAndConditions: string[];
  startDateLabel: string;
  endDateLabel: string;
  monthlySchedules: PublicMonthlyScheduleRow[];
}

export const publicContactInquirySchema = z.object({
  fullName: z.string().trim().min(2, 'Please enter your full name.').max(100),
  mobile: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, 'Please enter a valid 10-digit Indian mobile number.'),
  email: z.string().trim().email('Please enter a valid email address.').max(150),
  subject: z.string().trim().min(3, 'Please enter a brief subject.').max(120),
  message: z.string().trim().min(10, 'Please share at least 10 characters in your message.').max(1500),
});

export type PublicContactInquiryInput = z.infer<typeof publicContactInquirySchema>;

export const planStatusSchema = z.enum(PLAN_STATUSES);

/**
 * Pure schedule summary aggregator (integer paise) shared between backend plan builder and public APIs.
 */
export function computeScheduleTotals(
  rows: ReadonlyArray<{ installmentPaise: number; prizePaise: number; isActive: boolean }>,
) {
  const activeRows = rows.filter((r) => r.isActive);
  if (activeRows.length === 0) {
    return {
      monthCount: 0,
      minInstallmentPaise: 0,
      maxInstallmentPaise: 0,
      totalContributionPaise: 0,
      minPrizePaise: 0,
      maxPrizePaise: 0,
      totalPrizeSchedulePaise: 0,
    };
  }

  let minInstallmentPaise = activeRows[0].installmentPaise;
  let maxInstallmentPaise = activeRows[0].installmentPaise;
  let totalContributionPaise = 0;
  let minPrizePaise = activeRows[0].prizePaise;
  let maxPrizePaise = activeRows[0].prizePaise;
  let totalPrizeSchedulePaise = 0;

  for (const row of activeRows) {
    if (row.installmentPaise < minInstallmentPaise) minInstallmentPaise = row.installmentPaise;
    if (row.installmentPaise > maxInstallmentPaise) maxInstallmentPaise = row.installmentPaise;
    totalContributionPaise += row.installmentPaise;

    if (row.prizePaise < minPrizePaise) minPrizePaise = row.prizePaise;
    if (row.prizePaise > maxPrizePaise) maxPrizePaise = row.prizePaise;
    totalPrizeSchedulePaise += row.prizePaise;
  }

  return {
    monthCount: activeRows.length,
    minInstallmentPaise,
    maxInstallmentPaise,
    totalContributionPaise,
    minPrizePaise,
    maxPrizePaise,
    totalPrizeSchedulePaise,
  };
}
