import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type {
  AccountStatus,
  ApprovalStatus,
  CommissionAdjustmentStatus,
  EligibilitySnapshot,
  EnrollmentStatus,
  PortalScope,
} from '@magizh/shared';
import { hashPassword } from '../security/password.js';
import { generateRecordId } from '../security/tokens.js';
import { formatMemberCode, formatReferralCode } from '../config/idFormat.js';
import { createStarterPlans, type StoredChitPlan } from '../modules/public/publicPlanCatalog.js';

export interface StoredUser {
  id: string;
  mobile: string;
  email: string;
  passwordHash: string;
  userType: PortalScope;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
}

export interface StoredMemberProfile {
  userId: string;
  memberCode: string;
  fullName: string;
  townCity: string;
  referralCode: string;
  bankAccountHolder: string | null;
  bankName: string | null;
  accountNumberMasked: string | null;
  ifscCode: string | null;
  upiId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface StoredAdminUser {
  userId: string;
  fullName: string;
  roleName: string;
  permissions: string[];
  createdAt: string;
}

export interface StoredSession {
  id: string;
  userId: string;
  portalScope: PortalScope;
  tokenHash: string;
  expiresAt: string;
  revokedAt: string | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

export interface StoredPasswordResetToken {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: string;
  usedAt: string | null;
  createdAt: string;
}

export interface StoredActivationRequest {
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
  reviewedByAdminId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StoredEnrollment {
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
  activatedByAdminId: string;
}

export interface StoredReferralRelationship {
  id: string;
  referredMemberId: string;
  referrerMemberId: string;
  createdFromRequestId: string | null;
  lockedAt: string;
}

export interface StoredAuditLog {
  id: string;
  adminUserId: string;
  action: string;
  entityType: string;
  entityId: string;
  oldValues: Record<string, unknown> | null;
  newValues: Record<string, unknown> | null;
  reason: string | null;
  ipAddress: string | null;
  createdAt: string;
}

export interface StoredNotification {
  id: string;
  userId: string;
  category: string;
  title: string;
  body: string;
  readAt: string | null;
  createdAt: string;
}

export interface StoredSupportTicket {
  id: string;
  ticketCode: string;
  memberId: string;
  category: string;
  subject: string;
  message: string;
  status: 'OPEN' | 'RESOLVED';
  createdAt: string;
}

export interface StoredPaymentSubmission {
  id: string;
  enrollmentId: string;
  memberId: string;
  planName: string;
  installmentMonth: number;
  submittedAmountPaise: number;
  utrNumber: string;
  proofStorageKey: string;
  proofMimeType: string;
  submittedAt: string;
  status: ApprovalStatus;
  approvedAmountPaise: number | null;
  adminRemarks: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: string | null;
  idempotencyKey: string;
}

export interface StoredPaymentLedger {
  id: string;
  paymentSubmissionId: string;
  enrollmentId: string;
  memberId: string;
  planId: string;
  installmentMonth: number;
  amountPaise: number;
  idempotencyKey: string;
  approvedByAdminId: string;
  approvedAt: string;
}

export interface StoredCommissionLedger {
  id: string;
  paymentLedgerId: string;
  paymentSubmissionId: string;
  idempotencyKey: string;
  payingMemberId: string;
  referringMemberId: string;
  enrollmentId: string;
  planId: string;
  paymentMonth: number;
  eligiblePaymentSeqNo: number;
  approvedPaymentPaise: number;
  commissionRateBps: number;
  commissionPaise: number;
  cutoffEligible: boolean;
  cutoffEvaluatedDateIst: string;
  adjustmentStatus: CommissionAdjustmentStatus;
  approvalStatus: ApprovalStatus;
  calculatedAt: string;
}

export interface StoredLeaderAdjustment {
  id: string;
  leaderMemberId: string;
  leaderEnrollmentId: string;
  targetMonth: number;
  originalInstallmentPaise: number;
  commissionDeductionPaise: number;
  netAmountDuePaise: number;
  surplusHeldPaise: number;
  commissionIds: string[];
  updatedAt: string;
}

export interface StoredSeatAllocationRequest {
  id: string;
  enrollmentId: string;
  memberId: string;
  planId: string;
  planName: string;
  requestedMonth: number;
  publishedPrizePaise: number;
  eligibilitySnapshot: EligibilitySnapshot;
  memberNote: string | null;
  status: ApprovalStatus;
  adminRemarks: string | null;
  reviewedByAdminId: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface StoredSeatAllocationRecord {
  id: string;
  requestId: string;
  enrollmentId: string;
  memberId: string;
  planId: string;
  seatNumber: number;
  allocatedMonth: number;
  prizePaise: number;
  approvedByAdminId: string;
  allocatedAt: string;
}

export interface StoredOrgSettings {
  organizationName: string;
  defaultUpiId: string;
  supportEmail: string;
  officeHours: string;
  updatedAt: string;
}

export interface ChitStoreData {
  nextMemberSequence: number;
  nextEnrollmentSequence: number;
  nextTicketSequence: number;
  plans: StoredChitPlan[];
  settings: StoredOrgSettings;
  users: StoredUser[];
  memberProfiles: StoredMemberProfile[];
  adminUsers: StoredAdminUser[];
  sessions: StoredSession[];
  passwordResetTokens: StoredPasswordResetToken[];
  activationRequests: StoredActivationRequest[];
  enrollments: StoredEnrollment[];
  referralRelationships: StoredReferralRelationship[];
  paymentSubmissions: StoredPaymentSubmission[];
  paymentLedger: StoredPaymentLedger[];
  commissionLedger: StoredCommissionLedger[];
  leaderAdjustments: StoredLeaderAdjustment[];
  seatAllocationRequests: StoredSeatAllocationRequest[];
  seatAllocationRecords: StoredSeatAllocationRecord[];
  supportTickets: StoredSupportTicket[];
  auditLogs: StoredAuditLog[];
  notifications: StoredNotification[];
}

export interface ChitStoreOptions {
  persist?: boolean;
  filePath?: string;
  seedDevAdmin?: boolean;
  devAdminEmail?: string;
  devAdminPassword?: string;
  onSave?: (store: ChitStore) => void;
}

function createEmptyData(): ChitStoreData {
  return {
    nextMemberSequence: 1,
    nextEnrollmentSequence: 1,
    nextTicketSequence: 1,
    plans: createStarterPlans(),
    settings: {
      organizationName: 'MAGIZH SMART CHIT',
      defaultUpiId: 'magizhchit@upi',
      supportEmail: 'chit-support@magizhgroups.in',
      officeHours: 'Monday – Saturday, 9:30 AM – 6:30 PM IST',
      updatedAt: new Date().toISOString(),
    },
    users: [],
    memberProfiles: [],
    adminUsers: [],
    sessions: [],
    passwordResetTokens: [],
    activationRequests: [],
    enrollments: [],
    referralRelationships: [],
    paymentSubmissions: [],
    paymentLedger: [],
    commissionLedger: [],
    leaderAdjustments: [],
    seatAllocationRequests: [],
    seatAllocationRecords: [],
    supportTickets: [],
    auditLogs: [],
    notifications: [],
  };
}

/**
 * Isolated MAGIZH SMART CHIT Data Store (mirrors server/prisma/schema.prisma 1:1).
 * Uses atomic temp-file rename persistence in local dev (`server/private_data/`)
 * and pure in-memory isolation when `persist: false` in automated tests.
 */
export class ChitStore {
  public data: ChitStoreData;
  private readonly persist: boolean;
  private readonly filePath: string;
  private readonly onSave?: (store: ChitStore) => void;
  private readyPromise: Promise<void>;

  constructor(options: ChitStoreOptions = {}) {
    this.persist = options.persist ?? true;
    this.filePath =
      options.filePath ?? resolve(process.cwd(), 'private_data', 'magizh-chit-dev-store.json');
    this.onSave = options.onSave;
    this.data = this.loadInitialData();
    this.readyPromise = this.bootstrapAdminIfNeeded(options);
  }

  public async ready(): Promise<void> {
    await this.readyPromise;
  }

  public setReadyPromise(promise: Promise<void>): void {
    this.readyPromise = promise;
  }

  private loadInitialData(): ChitStoreData {
    if (!this.persist) return createEmptyData();
    try {
      if (existsSync(this.filePath)) {
        const raw = readFileSync(this.filePath, 'utf8');
        const parsed = JSON.parse(raw) as Partial<ChitStoreData>;
        return { ...createEmptyData(), ...parsed };
      }
    } catch {
      // Fall back cleanly if file does not exist or is unreadable on first run
    }
    return createEmptyData();
  }

  private async bootstrapAdminIfNeeded(options: ChitStoreOptions): Promise<void> {
    const shouldSeed = options.seedDevAdmin ?? false;
    if (!shouldSeed) return;
    if (this.data.adminUsers.length > 0) return;

    // Security requirement: NEVER use hardcoded fallback Admin credentials.
    // Both email and password must be explicitly provided via BOOTSTRAP_ADMIN_* env or test fixture.
    if (!options.devAdminEmail || !options.devAdminPassword) return;

    const adminEmail = options.devAdminEmail.trim().toLowerCase();
    const adminPassword = options.devAdminPassword;
    const now = new Date().toISOString();
    const userId = generateRecordId('usr_adm');
    const passwordHash = await hashPassword(adminPassword);

    this.data.users.push({
      id: userId,
      mobile: '9000000001',
      email: adminEmail,
      passwordHash,
      userType: 'ADMIN',
      status: 'ACTIVE',
      createdAt: now,
      updatedAt: now,
    });

    this.data.adminUsers.push({
      userId,
      fullName: 'MAGIZH Super Administrator',
      roleName: 'SUPER_ADMIN',
      permissions: [
        'plans.read',
        'plans.write',
        'activations.review',
        'members.read',
        'members.write',
        'payments.verify',
        'referrals.manage',
        'commissions.manage',
        'allocations.manage',
        'reports.read',
        'audit.read',
        'settings.write',
      ],
      createdAt: now,
    });

    this.recordAuditLog({
      adminUserId: userId,
      action: 'INITIAL_SUPER_ADMIN_PROVISIONED',
      entityType: 'AdminUser',
      entityId: userId,
      oldValues: null,
      newValues: { roleName: 'SUPER_ADMIN', status: 'ACTIVE' },
      reason: 'Initial SUPER_ADMIN provisioned from explicit bootstrap configuration.',
      ipAddress: null,
    });

    this.save();
  }

  public save(): void {
    if (this.onSave) {
      this.onSave(this);
      return;
    }
    if (!this.persist) return;
    const dir = dirname(this.filePath);
    if (!existsSync(dir)) {
      mkdirSync(dir, { recursive: true });
    }
    const tmp = `${this.filePath}.tmp`;
    writeFileSync(tmp, JSON.stringify(this.data, null, 2), 'utf8');
    renameSync(tmp, this.filePath);
  }

  public allocateNextMemberIdentity(): { memberCode: string; referralCode: string } {
    const seq = this.data.nextMemberSequence++;
    const memberCode = formatMemberCode(seq);
    const referralCode = formatReferralCode(memberCode);
    return { memberCode, referralCode };
  }

  public allocateNextEnrollmentCode(planCode: string): string {
    const seq = this.data.nextEnrollmentSequence++;
    return `${planCode}-E${String(seq).padStart(5, '0')}`;
  }

  public allocateNextTicketCode(): string {
    const seq = this.data.nextTicketSequence++;
    return `SUP-${String(seq).padStart(5, '0')}`;
  }

  public recordAuditLog(entry: Omit<StoredAuditLog, 'id' | 'createdAt'>): StoredAuditLog {
    const log: StoredAuditLog = {
      id: generateRecordId('aud'),
      ...entry,
      createdAt: new Date().toISOString(),
    };
    this.data.auditLogs.push(log);
    return log;
  }

  public addNotification(entry: Omit<StoredNotification, 'id' | 'readAt' | 'createdAt'>): StoredNotification {
    const notif: StoredNotification = {
      id: generateRecordId('ntf'),
      ...entry,
      readAt: null,
      createdAt: new Date().toISOString(),
    };
    this.data.notifications.push(notif);
    return notif;
  }
}
