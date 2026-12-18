import { describe, expect, it } from 'vitest';
import {
  calculateCommissionPaise,
  computeLeaderInstallmentBreakdown,
  formatINRFromPaise,
  getConfirmedCommissionRateBps,
  paiseToRupees,
  rupeesToPaise,
} from '../../shared/src/index.js';

describe('MAGIZH SMART CHIT — Exact Integer-Paise Money & Confirmed Q1–Q3 Math', () => {
  it('converts rupees to paise and formats INR with Indian grouping', () => {
    expect(rupeesToPaise(6600)).toBe(660000);
    expect(paiseToRupees(660000)).toBe(6600);
    expect(formatINRFromPaise(660000)).toBe('₹6,600');
    expect(formatINRFromPaise(12500000)).toBe('₹1,25,000');
    expect(formatINRFromPaise(646850)).toBe('₹6,468.50');
  });

  it('applies confirmed Q1 payment-sequence commission tiers (2%, 3%, 5%) within 15th cut-off', () => {
    expect(getConfirmedCommissionRateBps(1, true)).toBe(200); // 2%
    expect(getConfirmedCommissionRateBps(2, true)).toBe(300); // 3%
    expect(getConfirmedCommissionRateBps(3, true)).toBe(500); // 5%
    expect(getConfirmedCommissionRateBps(10, true)).toBe(500); // 5%
  });

  it('returns 0% commission for payments after the 15th cut-off (Confirmed Q2)', () => {
    expect(getConfirmedCommissionRateBps(1, false)).toBe(0);
    expect(getConfirmedCommissionRateBps(2, false)).toBe(0);
    expect(getConfirmedCommissionRateBps(5, false)).toBe(0);
    expect(calculateCommissionPaise(rupeesToPaise(6600), 0)).toBe(0);
  });

  it('reproduces the exact verified Q3 leader deduction example: ₹6,600 − ₹132 = ₹6,468', () => {
    const original = rupeesToPaise(6600);
    const rateBps = getConfirmedCommissionRateBps(1, true); // 2%
    const commission = calculateCommissionPaise(original, rateBps);
    expect(commission).toBe(rupeesToPaise(132));

    const breakdown = computeLeaderInstallmentBreakdown(original, commission);
    expect(breakdown).toEqual({
      originalInstallmentPaise: 660000,
      commissionDeductionPaise: 13200,
      netAmountDuePaise: 646800,
      requiresSurplusPolicyReview: false,
      surplusPaise: 0,
    });
    expect(formatINRFromPaise(breakdown.originalInstallmentPaise)).toBe('₹6,600');
    expect(formatINRFromPaise(breakdown.commissionDeductionPaise)).toBe('₹132');
    expect(formatINRFromPaise(breakdown.netAmountDuePaise)).toBe('₹6,468');
  });

  it('flags surplus without inventing a carry-forward or withdrawal policy (Q3-Open protection)', () => {
    const breakdown = computeLeaderInstallmentBreakdown(rupeesToPaise(5000), rupeesToPaise(5500));
    expect(breakdown.netAmountDuePaise).toBe(0);
    expect(breakdown.requiresSurplusPolicyReview).toBe(true);
    expect(breakdown.surplusPaise).toBe(rupeesToPaise(500));
  });
});
