import { z } from 'zod';
import type { AccountStatus, ApprovalStatus, EnrollmentStatus, PortalScope } from './enums.js';

export const indianMobileSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number.');

export const strongPasswordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters long.')
  .max(128, 'Password is too long.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/\d/, 'Password must include at least one number.');

export const optionalReferralCodeSchema = z
  .string()
  .trim()
  .max(32, 'Referral ID is too long.')
  .optional()
  .transform((val) => (val && val.length > 0 ? val.toUpperCase() : undefined));

export const optionalExternalShoppingMemberIdSchema = z
  .string()
  .trim()
  .max(64, 'MAGIZH SHOPPING Member ID is too long.')
  .optional()
  .transform((val) => (val && val.length > 0 ? val.toUpperCase() : undefined))
  .refine((val) => !val || /^[A-Z0-9_-]{3,64}$/.test(val), {
    message: 'Enter a valid MAGIZH SHOPPING Member ID (letters, numbers, hyphen, or underscore).',
  });

export const publicActivationRegistrationSchema = z
  .object({
    planSlug: z.string().trim().min(1, 'Selected chit plan is required.'),
    fullName: z.string().trim().min(2, 'Full Name must be at least 2 characters.').max(120),
    mobile: indianMobileSchema,
    townCity: z.string().trim().min(2, 'Town / City is required.').max(100),
    email: z.string().trim().toLowerCase().email('Enter a valid email address.').max(150),
    password: strongPasswordSchema,
    confirmPassword: z.string(),
    referralCode: optionalReferralCodeSchema,
    externalShoppingMemberId: optionalExternalShoppingMemberIdSchema,
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export const ssoExchangeSchema = z.object({
  assertion: z.string().trim().min(32, 'Signed SSO assertion is required.'),
});

export const ssoLinkAccountSchema = z.object({
  assertion: z.string().trim().min(32, 'Signed SSO assertion is required.'),
  mobile: indianMobileSchema,
  password: z.string().min(1, 'Existing MAGIZH SMART CHIT password is required.'),
});

export const ssoBackchannelLogoutSchema = z.object({
  logoutToken: z.string().trim().min(32, 'Signed back-channel logout token is required.'),
});

export type PublicActivationRegistrationInput = z.infer<typeof publicActivationRegistrationSchema>;

export const memberLoginSchema = z.object({
  mobile: indianMobileSchema,
  password: z.string().min(1, 'Password is required.'),
});

export type MemberLoginInput = z.infer<typeof memberLoginSchema>;

export const adminLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid admin email address.'),
  password: z.string().min(1, 'Password is required.'),
});

export type AdminLoginInput = z.infer<typeof adminLoginSchema>;

export const forgotPasswordSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(5, 'Enter your registered 10-digit mobile number or email address.'),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    token: z.string().trim().min(16, 'Reset token is missing or invalid.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match.',
    path: ['confirmPassword'],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: strongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  });

export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;

export const adminStrongPasswordSchema = z
  .string()
  .min(12, 'Administrator password must be at least 12 characters long.')
  .max(128, 'Password is too long.')
  .regex(/[A-Z]/, 'Password must include at least one uppercase letter.')
  .regex(/[a-z]/, 'Password must include at least one lowercase letter.')
  .regex(/\d/, 'Password must include at least one number.');

export const adminChangePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required.'),
    newPassword: adminStrongPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'New passwords do not match.',
    path: ['confirmPassword'],
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from your current password.',
    path: ['newPassword'],
  });

export type AdminChangePasswordInput = z.infer<typeof adminChangePasswordSchema>;

export const adminReviewDecisionSchema = z.object({
  adminNote: z.string().trim().max(500).optional(),
});

export type AdminReviewDecisionInput = z.infer<typeof adminReviewDecisionSchema>;

export interface AuthenticatedMemberView {
  userId: string;
  memberCode: string;
  externalShoppingMemberId?: string | null;
  referralCode: string;
  fullName: string;
  mobile: string;
  email: string;
  townCity: string;
  status: AccountStatus;
  portalScope: PortalScope;
  enrollments: Array<{
    id: string;
    enrollmentCode: string;
    planId: string;
    planSlug: string;
    planName: string;
    planVersionNumber: number;
    durationMonths: number;
    status: EnrollmentStatus;
    activatedAt: string;
  }>;
  pendingRequests: Array<{
    id: string;
    planId: string;
    planSlug: string;
    planName: string;
    status: ApprovalStatus;
    createdAt: string;
  }>;
}

export interface AuthenticatedAdminView {
  userId: string;
  fullName: string;
  email: string;
  roleName: string;
  permissions: string[];
  portalScope: PortalScope;
}

export interface AdminActivationRequestItem {
  id: string;
  status: ApprovalStatus;
  createdAt: string;
  reviewedAt: string | null;
  adminNote: string | null;
  applicant: {
    userId: string;
    memberCode: string;
    fullName: string;
    mobile: string;
    email: string;
    townCity: string;
    accountStatus: AccountStatus;
  };
  plan: {
    id: string;
    planCode: string;
    slug: string;
    name: string;
    durationMonths: number;
    versionNumber: number;
  };
  referral: {
    submittedCode: string | null;
    resolvedReferrerName: string | null;
    resolvedReferrerMemberCode: string | null;
  };
}
