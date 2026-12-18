/**
 * Centralized Member ID and Referral ID formatter.
 * NOTE (Q5-Open): `MG000001` is the proposed default format pending final user confirmation.
 * Keeping formatting centralized allows instant reconfiguration before production migration.
 */
export interface IdFormatConfig {
  memberPrefix: string;
  memberPadLength: number;
  referralMode: 'SAME_AS_MEMBER_ID' | 'PREFIXED';
  referralPrefix: string;
}

export const DEFAULT_ID_FORMAT: IdFormatConfig = {
  memberPrefix: 'MG',
  memberPadLength: 6,
  referralMode: 'SAME_AS_MEMBER_ID',
  referralPrefix: 'REF-',
};

export function formatMemberCode(sequenceNumber: number, cfg: IdFormatConfig = DEFAULT_ID_FORMAT): string {
  return `${cfg.memberPrefix}${String(sequenceNumber).padStart(cfg.memberPadLength, '0')}`;
}

export function formatReferralCode(
  memberCode: string,
  cfg: IdFormatConfig = DEFAULT_ID_FORMAT,
): string {
  if (cfg.referralMode === 'PREFIXED') {
    return `${cfg.referralPrefix}${memberCode}`;
  }
  return memberCode;
}
