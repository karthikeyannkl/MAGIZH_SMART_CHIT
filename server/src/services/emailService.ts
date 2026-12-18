import nodemailer, { type Transporter } from 'nodemailer';
import { formatINRFromPaise } from '@magizh/shared';
import type { AppEnv } from '../config/env.js';

export interface EmailMessagePayload {
  to: string;
  subject: string;
  text: string;
  html: string;
  category:
    | 'PASSWORD_RESET'
    | 'ACTIVATION_RECEIVED'
    | 'ACTIVATION_APPROVED'
    | 'ACTIVATION_REJECTED'
    | 'PAYMENT_APPROVED'
    | 'PAYMENT_REJECTED'
    | 'COMMISSION_CREDITED'
    | 'ALLOCATION_APPROVED'
    | 'ALLOCATION_REJECTED'
    | 'PAYMENT_REMINDER'
    | 'ADMIN_ALERT';
}

export interface SentEmailLogEntry {
  to: string;
  subject: string;
  category: EmailMessagePayload['category'];
  sentAt: string;
  deliveredVia: 'smtp' | 'disabled_capture';
}

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function wrapEmeraldTemplate(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html>
<html lang="en">
<body style="margin:0;padding:24px;background:#F7F4EA;font-family:Inter,Arial,sans-serif;color:#0F172A;">
  <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:14px;overflow:hidden;">
    <div style="background:#103D32;padding:20px 24px;color:#FFFFFF;">
      <div style="font-size:12px;letter-spacing:1.2px;color:#C9A45C;font-weight:700;">MAGIZH SMART CHIT</div>
      <h1 style="margin:6px 0 0;font-size:18px;font-weight:700;">${escapeHtml(title)}</h1>
    </div>
    <div style="padding:24px;font-size:14px;line-height:1.6;">
      ${bodyHtml}
    </div>
    <div style="padding:14px 24px;background:#F7F4EA;border-top:1px solid #E2E8F0;font-size:12px;color:#64748B;">
      This is an automated security &amp; ledger notification from MAGIZH SMART CHIT (magizhgroups.in/chit). Never share your password or reset link with anyone.
    </div>
  </div>
</body>
</html>`;
}

/**
 * Production Transactional Email Service (AIC CLOUD SMTP / standard SMTP compatible).
 * - Uses nodemailer over TLS/STARTTLS when EMAIL_ENABLED=true.
 * - Never logs passwords, SMTP secrets, or raw reset tokens.
 * - In test/disabled mode, captures sanitized dispatch metadata for automated verification.
 */
export class EmailService {
  private readonly transporter: Transporter | null;
  private readonly fromAddress: string;
  private readonly publicAppUrl: string;
  private readonly adminAlertEmail?: string;
  public readonly capturedDispatches: SentEmailLogEntry[] = [];

  constructor(private readonly env: AppEnv) {
    this.fromAddress = env.EMAIL_FROM ?? 'MAGIZH SMART CHIT <noreply@magizhgroups.in>';
    this.publicAppUrl = env.PUBLIC_APP_URL.replace(/\/+$/, '');
    this.adminAlertEmail = env.ADMIN_ALERT_EMAIL;

    if (env.EMAIL_ENABLED && env.SMTP_HOST) {
      this.transporter = nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: env.SMTP_PORT,
        secure: env.SMTP_SECURE,
        auth:
          env.SMTP_USER && env.SMTP_PASS
            ? {
                user: env.SMTP_USER,
                pass: env.SMTP_PASS,
              }
            : undefined,
      });
    } else {
      this.transporter = null;
    }
  }

  public isSmtpConfigured(): boolean {
    return this.transporter !== null;
  }

  public async send(payload: EmailMessagePayload): Promise<void> {
    const sentAt = new Date().toISOString();
    if (!this.transporter) {
      this.capturedDispatches.push({
        to: payload.to,
        subject: payload.subject,
        category: payload.category,
        sentAt,
        deliveredVia: 'disabled_capture',
      });
      return;
    }

    try {
      await this.transporter.sendMail({
        from: this.fromAddress,
        to: payload.to,
        subject: payload.subject,
        text: payload.text,
        html: payload.html,
      });
      this.capturedDispatches.push({
        to: payload.to,
        subject: payload.subject,
        category: payload.category,
        sentAt,
        deliveredVia: 'smtp',
      });
    } catch (err) {
      // Never leak SMTP credentials or reset links in logs
      console.error(
        `[MAGIZH-EMAIL] Failed to dispatch ${payload.category} email:`,
        err instanceof Error ? err.message : 'SMTP error',
      );
    }
  }

  public async sendPasswordResetEmail(params: {
    to: string;
    fullName: string;
    rawResetToken: string;
    expiresMinutes: number;
  }): Promise<void> {
    const resetUrl = `${this.publicAppUrl}/reset-password?token=${encodeURIComponent(params.rawResetToken)}`;
    const html = wrapEmeraldTemplate(
      'Reset Your Password',
      `<p>Hello ${escapeHtml(params.fullName)},</p>
       <p>We received a request to reset your MAGIZH SMART CHIT member password. This link expires in <strong>${params.expiresMinutes} minutes</strong> and can only be used once.</p>
       <p style="margin:20px 0;"><a href="${resetUrl}" style="display:inline-block;padding:12px 20px;background:#0F6B4F;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;">Reset Password</a></p>
       <p>If you did not request this reset, you may safely ignore this email.</p>`,
    );
    await this.send({
      to: params.to,
      subject: 'MAGIZH SMART CHIT — Password Reset Instructions',
      text: `Hello ${params.fullName}, reset your password within ${params.expiresMinutes} minutes: ${resetUrl}`,
      html,
      category: 'PASSWORD_RESET',
    });
  }

  public async sendActivationDecisionEmail(params: {
    to: string;
    fullName: string;
    memberCode: string;
    planName: string;
    approved: boolean;
    adminNote?: string | null;
  }): Promise<void> {
    if (params.approved) {
      const loginUrl = `${this.publicAppUrl}/login`;
      const html = wrapEmeraldTemplate(
        'Chit Plan Activation Approved',
        `<p>Hello ${escapeHtml(params.fullName)},</p>
         <p>Your account (Member ID: <strong>${escapeHtml(params.memberCode)}</strong>) and plan <strong>${escapeHtml(params.planName)}</strong> have been approved by the Administrator.</p>
         <p style="margin:20px 0;"><a href="${loginUrl}" style="display:inline-block;padding:12px 20px;background:#0F6B4F;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;">Open Member Portal</a></p>`,
      );
      await this.send({
        to: params.to,
        subject: `MAGIZH SMART CHIT — Approved: ${params.planName}`,
        text: `Hello ${params.fullName}, your Member ID ${params.memberCode} and plan ${params.planName} are active. Login at ${loginUrl}`,
        html,
        category: 'ACTIVATION_APPROVED',
      });
    } else {
      const html = wrapEmeraldTemplate(
        'Plan Activation Update',
        `<p>Hello ${escapeHtml(params.fullName)},</p>
         <p>Your activation request for <strong>${escapeHtml(params.planName)}</strong> was not approved.</p>
         ${params.adminNote ? `<p><strong>Remarks:</strong> ${escapeHtml(params.adminNote)}</p>` : ''}`,
      );
      await this.send({
        to: params.to,
        subject: `MAGIZH SMART CHIT — Activation Update: ${params.planName}`,
        text: `Hello ${params.fullName}, your activation request for ${params.planName} was rejected. ${params.adminNote ?? ''}`,
        html,
        category: 'ACTIVATION_REJECTED',
      });
    }
  }

  public async sendPaymentDecisionEmail(params: {
    to: string;
    fullName: string;
    planName: string;
    installmentMonth: number;
    utrNumber: string;
    approved: boolean;
    approvedAmountPaise?: number;
    adminRemarks?: string | null;
  }): Promise<void> {
    if (params.approved && params.approvedAmountPaise !== undefined) {
      const amount = formatINRFromPaise(params.approvedAmountPaise);
      const html = wrapEmeraldTemplate(
        'Payment Approved & Credited',
        `<p>Hello ${escapeHtml(params.fullName)},</p>
         <p>Your Month ${params.installmentMonth} payment for <strong>${escapeHtml(params.planName)}</strong> has been verified and credited to the official ledger.</p>
         <p><strong>Approved Amount:</strong> ${amount}<br/><strong>UTR Reference:</strong> ${escapeHtml(params.utrNumber)}</p>`,
      );
      await this.send({
        to: params.to,
        subject: `MAGIZH SMART CHIT — Payment Verified (${amount})`,
        text: `Hello ${params.fullName}, Month ${params.installmentMonth} payment of ${amount} (UTR ${params.utrNumber}) for ${params.planName} is verified and credited.`,
        html,
        category: 'PAYMENT_APPROVED',
      });
    } else {
      const html = wrapEmeraldTemplate(
        'Payment Proof Rejected',
        `<p>Hello ${escapeHtml(params.fullName)},</p>
         <p>Your Month ${params.installmentMonth} payment submission (UTR: <strong>${escapeHtml(params.utrNumber)}</strong>) for <strong>${escapeHtml(params.planName)}</strong> could not be approved.</p>
         ${params.adminRemarks ? `<p><strong>Admin Remarks:</strong> ${escapeHtml(params.adminRemarks)}</p>` : ''}
         <p>Please review the remarks and submit a valid UPI payment proof in your Member Portal.</p>`,
      );
      await this.send({
        to: params.to,
        subject: `MAGIZH SMART CHIT — Payment Verification Update (Month ${params.installmentMonth})`,
        text: `Hello ${params.fullName}, your Month ${params.installmentMonth} payment submission (UTR ${params.utrNumber}) was rejected. Remarks: ${params.adminRemarks ?? ''}`,
        html,
        category: 'PAYMENT_REJECTED',
      });
    }
  }

  public async sendCommissionCreditedEmail(params: {
    to: string;
    fullName: string;
    commissionPaise: number;
    appliedDeductionPaise: number;
    carriedForwardBalancePaise: number;
  }): Promise<void> {
    const comm = formatINRFromPaise(params.commissionPaise);
    const applied = formatINRFromPaise(params.appliedDeductionPaise);
    const carry = formatINRFromPaise(params.carriedForwardBalancePaise);
    const html = wrapEmeraldTemplate(
      'Referral Commission Credited',
      `<p>Hello ${escapeHtml(params.fullName)},</p>
       <p>A qualifying <strong>2% referral commission (${comm})</strong> has been credited to your commission ledger.</p>
       <p><strong>Applied to Upcoming Installment(s):</strong> ${applied}<br/>
       <strong>Carried-Forward Commission Balance:</strong> ${carry}</p>`,
    );
    await this.send({
      to: params.to,
      subject: `MAGIZH SMART CHIT — 2% Referral Commission Credited (${comm})`,
      text: `Hello ${params.fullName}, 2% referral commission of ${comm} credited. Applied: ${applied}. Carry-forward balance: ${carry}.`,
      html,
      category: 'COMMISSION_CREDITED',
    });
  }

  /**
   * Monthly Payment Reminder email.
   * STRICT MEMBER UI RULE: Displays ONLY the combined effective installment total (`originalInstallmentPaise`),
   * NEVER showing Additional Bidding as a separate line item!
   */
  public async sendMonthlyPaymentReminderEmail(params: {
    to: string;
    fullName: string;
    planName: string;
    monthNumber: number;
    dueDateLabel: string;
    combinedInstallmentPaise: number;
    commissionDeductionPaise: number;
    netAmountDuePaise: number;
  }): Promise<void> {
    const combined = formatINRFromPaise(params.combinedInstallmentPaise);
    const deduction = formatINRFromPaise(params.commissionDeductionPaise);
    const netDue = formatINRFromPaise(params.netAmountDuePaise);
    const html = wrapEmeraldTemplate(
      `Monthly Payment Reminder — Month ${params.monthNumber}`,
      `<p>Hello ${escapeHtml(params.fullName)},</p>
       <p>This is a reminder for your upcoming installment on <strong>${escapeHtml(params.planName)}</strong> (${escapeHtml(params.dueDateLabel)}).</p>
       <p><strong>Monthly Installment:</strong> ${combined}<br/>
       ${params.commissionDeductionPaise > 0 ? `<strong>Referral Commission Deduction:</strong> &minus; ${deduction}<br/>` : ''}
       <strong>Net Amount Due:</strong> ${netDue}</p>
       <p><a href="${this.publicAppUrl}/member/payments" style="display:inline-block;padding:12px 20px;background:#C65B2A;color:#FFFFFF;text-decoration:none;border-radius:8px;font-weight:600;">Pay via Member Portal</a></p>`,
    );
    await this.send({
      to: params.to,
      subject: `MAGIZH SMART CHIT — Month ${params.monthNumber} Installment Due (${netDue})`,
      text: `Hello ${params.fullName}, Month ${params.monthNumber} installment for ${params.planName}: Installment ${combined}, Commission Deduction ${deduction}, Net Amount Due ${netDue}.`,
      html,
      category: 'PAYMENT_REMINDER',
    });
  }

  public async sendAdminAlert(subject: string, details: string): Promise<void> {
    if (!this.adminAlertEmail) return;
    const html = wrapEmeraldTemplate(subject, `<p>${escapeHtml(details)}</p>`);
    await this.send({
      to: this.adminAlertEmail,
      subject: `[MAGIZH ADMIN] ${subject}`,
      text: details,
      html,
      category: 'ADMIN_ALERT',
    });
  }
}
