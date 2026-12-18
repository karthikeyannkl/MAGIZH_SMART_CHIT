-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserType" AS ENUM ('MEMBER', 'ADMIN');

-- CreateEnum
CREATE TYPE "AccountStatus" AS ENUM ('PENDING', 'ACTIVE', 'REJECTED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PortalScope" AS ENUM ('MEMBER', 'ADMIN');

-- CreateEnum
CREATE TYPE "PlanStatus" AS ENUM ('DRAFT', 'PUBLISHED', 'CLOSED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "ApprovalStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "EnrollmentStatus" AS ENUM ('ACTIVE', 'COMPLETED', 'DEFAULTED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "PaymentLedgerEntryType" AS ENUM ('INSTALLMENT_CREDIT', 'COMMISSION_ADJUSTMENT', 'REVERSAL');

-- CreateEnum
CREATE TYPE "CommissionAdjustmentStatus" AS ENUM ('PENDING', 'APPLIED_TO_SAME_MONTH_INSTALLMENT', 'ON_HOLD_PENDING_POLICY');

-- CreateEnum
CREATE TYPE "SupportTicketStatus" AS ENUM ('OPEN', 'RESOLVED');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "mobile" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "password_hash" TEXT NOT NULL,
    "user_type" "UserType" NOT NULL,
    "status" "AccountStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_profiles" (
    "user_id" TEXT NOT NULL,
    "member_code" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "town_city" TEXT NOT NULL,
    "referral_code" TEXT NOT NULL,
    "bank_account_holder" TEXT,
    "bank_name" TEXT,
    "account_number_encrypted" TEXT,
    "ifsc_code" TEXT,
    "upi_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "member_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "permissions" TEXT[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_users" (
    "user_id" TEXT NOT NULL,
    "full_name" TEXT NOT NULL,
    "role_id" TEXT NOT NULL,
    "password_updated_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "admin_users_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "portal_scope" "PortalScope" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "ip_address" TEXT,
    "user_agent" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "used_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chit_plans" (
    "id" TEXT NOT NULL,
    "plan_code" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "short_description" TEXT NOT NULL DEFAULT '',
    "description" TEXT NOT NULL,
    "duration_months" INTEGER NOT NULL,
    "max_seats" INTEGER NOT NULL,
    "start_date_label" TEXT NOT NULL DEFAULT '',
    "end_date_label" TEXT NOT NULL DEFAULT '',
    "start_date" TIMESTAMP(3),
    "end_date" TIMESTAMP(3),
    "upi_id" TEXT NOT NULL,
    "applicable_fees" TEXT NOT NULL DEFAULT '',
    "payment_deadlines" TEXT NOT NULL DEFAULT '',
    "terms_markdown" TEXT NOT NULL DEFAULT '',
    "rules_metadata_json" JSONB,
    "is_illustrative_dev_catalog" BOOLEAN NOT NULL DEFAULT false,
    "status" "PlanStatus" NOT NULL DEFAULT 'DRAFT',
    "active_version_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chit_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_versions" (
    "id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "change_reason" TEXT,
    "created_by_admin_id" TEXT,
    "effective_from" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "total_installment_paise" BIGINT NOT NULL,
    "total_prize_paise" BIGINT NOT NULL,
    "min_installment_paise" BIGINT NOT NULL,
    "max_installment_paise" BIGINT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "monthly_plan_schedules" (
    "id" TEXT NOT NULL,
    "plan_version_id" TEXT NOT NULL,
    "month_number" INTEGER NOT NULL,
    "installment_paise" BIGINT NOT NULL,
    "prize_paise" BIGINT NOT NULL,
    "due_date_label" TEXT NOT NULL DEFAULT '',
    "due_date" TIMESTAMP(3),
    "special_benefit" TEXT,
    "description" TEXT,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "monthly_plan_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "plan_activation_requests" (
    "id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "plan_version_id" TEXT NOT NULL,
    "submitted_referral_code" TEXT,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "admin_note" TEXT,
    "reviewed_by_admin_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "plan_activation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_plan_enrollments" (
    "id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "plan_version_id" TEXT NOT NULL,
    "enrollment_code" TEXT NOT NULL,
    "status" "EnrollmentStatus" NOT NULL DEFAULT 'ACTIVE',
    "activated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "activated_by_admin_id" TEXT NOT NULL,

    CONSTRAINT "member_plan_enrollments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_submissions" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "plan_name" TEXT NOT NULL DEFAULT '',
    "installment_month" INTEGER NOT NULL,
    "submitted_amount_paise" BIGINT NOT NULL,
    "utr_number" TEXT NOT NULL,
    "proof_storage_key" TEXT NOT NULL,
    "proof_mime_type" TEXT NOT NULL,
    "submitted_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "approved_amount_paise" BIGINT,
    "admin_remarks" TEXT,
    "reviewed_by_admin_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "idempotency_key" TEXT NOT NULL,

    CONSTRAINT "payment_submissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_ledger" (
    "id" TEXT NOT NULL,
    "payment_submission_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "installment_month" INTEGER NOT NULL,
    "amount_paise" BIGINT NOT NULL,
    "entry_type" "PaymentLedgerEntryType" NOT NULL DEFAULT 'INSTALLMENT_CREDIT',
    "idempotency_key" TEXT NOT NULL,
    "approved_by_admin_id" TEXT NOT NULL,
    "approved_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_relationships" (
    "id" TEXT NOT NULL,
    "referred_member_id" TEXT NOT NULL,
    "referrer_member_id" TEXT NOT NULL,
    "created_from_request_id" TEXT,
    "locked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_relationships_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "referral_commission_ledger" (
    "id" TEXT NOT NULL,
    "payment_ledger_id" TEXT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "paying_member_id" TEXT NOT NULL,
    "referring_member_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "payment_month" INTEGER NOT NULL,
    "eligible_payment_seq_no" INTEGER NOT NULL,
    "approved_payment_paise" BIGINT NOT NULL,
    "commission_rate_bps" INTEGER NOT NULL,
    "commission_paise" BIGINT NOT NULL,
    "cutoff_eligible" BOOLEAN NOT NULL,
    "cutoff_evaluated_date_ist" TEXT NOT NULL DEFAULT '',
    "adjustment_status" "CommissionAdjustmentStatus" NOT NULL DEFAULT 'PENDING',
    "approval_status" "ApprovalStatus" NOT NULL DEFAULT 'APPROVED',
    "calculated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "referral_commission_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "leader_installment_adjustments" (
    "id" TEXT NOT NULL,
    "leader_member_id" TEXT NOT NULL,
    "leader_enrollment_id" TEXT NOT NULL,
    "target_month" INTEGER NOT NULL,
    "original_installment_paise" BIGINT NOT NULL,
    "commission_deduction_paise" BIGINT NOT NULL,
    "net_amount_due_paise" BIGINT NOT NULL,
    "surplus_held_paise" BIGINT NOT NULL DEFAULT 0,
    "commission_ids_json" JSONB NOT NULL DEFAULT '[]',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "leader_installment_adjustments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seat_allocation_requests" (
    "id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "requested_month" INTEGER NOT NULL,
    "published_prize_paise" BIGINT NOT NULL,
    "eligibility_snapshot_json" JSONB NOT NULL,
    "member_note" TEXT,
    "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING',
    "admin_remarks" TEXT,
    "reviewed_by_admin_id" TEXT,
    "reviewed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seat_allocation_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seat_allocation_records" (
    "id" TEXT NOT NULL,
    "request_id" TEXT NOT NULL,
    "enrollment_id" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "plan_id" TEXT NOT NULL,
    "seat_number" INTEGER NOT NULL,
    "allocated_month" INTEGER NOT NULL,
    "prize_paise" BIGINT NOT NULL,
    "approved_by_admin_id" TEXT NOT NULL,
    "allocated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "seat_allocation_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "support_tickets" (
    "id" TEXT NOT NULL,
    "ticket_code" TEXT NOT NULL,
    "member_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "subject" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "status" "SupportTicketStatus" NOT NULL DEFAULT 'OPEN',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "support_tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "org_settings" (
    "id" TEXT NOT NULL DEFAULT 'default',
    "organization_name" TEXT NOT NULL,
    "default_upi_id" TEXT NOT NULL,
    "support_email" TEXT NOT NULL,
    "office_hours" TEXT NOT NULL,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "org_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "read_at" TIMESTAMP(3),
    "metadata_json" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "admin_audit_logs" (
    "id" TEXT NOT NULL,
    "admin_user_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "entity_type" TEXT NOT NULL,
    "entity_id" TEXT NOT NULL,
    "old_values_json" JSONB,
    "new_values_json" JSONB,
    "reason" TEXT,
    "ip_address" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "admin_audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_mobile_key" ON "users"("mobile");

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "member_profiles_member_code_key" ON "member_profiles"("member_code");

-- CreateIndex
CREATE UNIQUE INDEX "member_profiles_referral_code_key" ON "member_profiles"("referral_code");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_portal_scope_idx" ON "sessions"("user_id", "portal_scope");

-- CreateIndex
CREATE INDEX "sessions_user_id_revoked_at_idx" ON "sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "chit_plans_plan_code_key" ON "chit_plans"("plan_code");

-- CreateIndex
CREATE UNIQUE INDEX "chit_plans_slug_key" ON "chit_plans"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "chit_plans_active_version_id_key" ON "chit_plans"("active_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "plan_versions_plan_id_version_number_key" ON "plan_versions"("plan_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "monthly_plan_schedules_plan_version_id_month_number_key" ON "monthly_plan_schedules"("plan_version_id", "month_number");

-- CreateIndex
CREATE INDEX "plan_activation_requests_member_id_plan_id_status_idx" ON "plan_activation_requests"("member_id", "plan_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "member_plan_enrollments_enrollment_code_key" ON "member_plan_enrollments"("enrollment_code");

-- CreateIndex
CREATE INDEX "member_plan_enrollments_member_id_status_idx" ON "member_plan_enrollments"("member_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "payment_submissions_idempotency_key_key" ON "payment_submissions"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_submissions_enrollment_id_installment_month_idx" ON "payment_submissions"("enrollment_id", "installment_month");

-- CreateIndex
CREATE INDEX "payment_submissions_status_submitted_at_idx" ON "payment_submissions"("status", "submitted_at");

-- CreateIndex
CREATE INDEX "payment_submissions_utr_number_idx" ON "payment_submissions"("utr_number");

-- CreateIndex
CREATE UNIQUE INDEX "payment_ledger_payment_submission_id_key" ON "payment_ledger"("payment_submission_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_ledger_idempotency_key_key" ON "payment_ledger"("idempotency_key");

-- CreateIndex
CREATE INDEX "payment_ledger_enrollment_id_installment_month_idx" ON "payment_ledger"("enrollment_id", "installment_month");

-- CreateIndex
CREATE UNIQUE INDEX "referral_relationships_referred_member_id_key" ON "referral_relationships"("referred_member_id");

-- CreateIndex
CREATE INDEX "referral_relationships_referrer_member_id_idx" ON "referral_relationships"("referrer_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_commission_ledger_payment_ledger_id_key" ON "referral_commission_ledger"("payment_ledger_id");

-- CreateIndex
CREATE UNIQUE INDEX "referral_commission_ledger_idempotency_key_key" ON "referral_commission_ledger"("idempotency_key");

-- CreateIndex
CREATE INDEX "referral_commission_ledger_referring_member_id_payment_mont_idx" ON "referral_commission_ledger"("referring_member_id", "payment_month");

-- CreateIndex
CREATE UNIQUE INDEX "leader_installment_adjustments_leader_enrollment_id_target__key" ON "leader_installment_adjustments"("leader_enrollment_id", "target_month");

-- CreateIndex
CREATE INDEX "seat_allocation_requests_enrollment_id_status_idx" ON "seat_allocation_requests"("enrollment_id", "status");

-- CreateIndex
CREATE UNIQUE INDEX "seat_allocation_records_request_id_key" ON "seat_allocation_records"("request_id");

-- CreateIndex
CREATE INDEX "seat_allocation_records_member_id_idx" ON "seat_allocation_records"("member_id");

-- CreateIndex
CREATE UNIQUE INDEX "seat_allocation_records_plan_id_seat_number_key" ON "seat_allocation_records"("plan_id", "seat_number");

-- CreateIndex
CREATE UNIQUE INDEX "support_tickets_ticket_code_key" ON "support_tickets"("ticket_code");

-- CreateIndex
CREATE INDEX "support_tickets_member_id_created_at_idx" ON "support_tickets"("member_id", "created_at");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_idx" ON "notifications"("user_id", "read_at");

-- CreateIndex
CREATE INDEX "admin_audit_logs_entity_type_entity_id_idx" ON "admin_audit_logs"("entity_type", "entity_id");

-- CreateIndex
CREATE INDEX "admin_audit_logs_created_at_idx" ON "admin_audit_logs"("created_at");

-- AddForeignKey
ALTER TABLE "member_profiles" ADD CONSTRAINT "member_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_users" ADD CONSTRAINT "admin_users_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chit_plans" ADD CONSTRAINT "chit_plans_active_version_id_fkey" FOREIGN KEY ("active_version_id") REFERENCES "plan_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "chit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_versions" ADD CONSTRAINT "plan_versions_created_by_admin_id_fkey" FOREIGN KEY ("created_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "monthly_plan_schedules" ADD CONSTRAINT "monthly_plan_schedules_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "plan_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activation_requests" ADD CONSTRAINT "plan_activation_requests_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activation_requests" ADD CONSTRAINT "plan_activation_requests_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "chit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activation_requests" ADD CONSTRAINT "plan_activation_requests_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "plan_activation_requests" ADD CONSTRAINT "plan_activation_requests_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_plan_enrollments" ADD CONSTRAINT "member_plan_enrollments_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_plan_enrollments" ADD CONSTRAINT "member_plan_enrollments_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "chit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_plan_enrollments" ADD CONSTRAINT "member_plan_enrollments_plan_version_id_fkey" FOREIGN KEY ("plan_version_id") REFERENCES "plan_versions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_plan_enrollments" ADD CONSTRAINT "member_plan_enrollments_activated_by_admin_id_fkey" FOREIGN KEY ("activated_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "member_plan_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_submissions" ADD CONSTRAINT "payment_submissions_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_payment_submission_id_fkey" FOREIGN KEY ("payment_submission_id") REFERENCES "payment_submissions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "member_plan_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "chit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payment_ledger" ADD CONSTRAINT "payment_ledger_approved_by_admin_id_fkey" FOREIGN KEY ("approved_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_relationships" ADD CONSTRAINT "referral_relationships_referred_member_id_fkey" FOREIGN KEY ("referred_member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_relationships" ADD CONSTRAINT "referral_relationships_referrer_member_id_fkey" FOREIGN KEY ("referrer_member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_commission_ledger" ADD CONSTRAINT "referral_commission_ledger_payment_ledger_id_fkey" FOREIGN KEY ("payment_ledger_id") REFERENCES "payment_ledger"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_commission_ledger" ADD CONSTRAINT "referral_commission_ledger_paying_member_id_fkey" FOREIGN KEY ("paying_member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_commission_ledger" ADD CONSTRAINT "referral_commission_ledger_referring_member_id_fkey" FOREIGN KEY ("referring_member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_commission_ledger" ADD CONSTRAINT "referral_commission_ledger_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "member_plan_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "referral_commission_ledger" ADD CONSTRAINT "referral_commission_ledger_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "chit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leader_installment_adjustments" ADD CONSTRAINT "leader_installment_adjustments_leader_member_id_fkey" FOREIGN KEY ("leader_member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "leader_installment_adjustments" ADD CONSTRAINT "leader_installment_adjustments_leader_enrollment_id_fkey" FOREIGN KEY ("leader_enrollment_id") REFERENCES "member_plan_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_allocation_requests" ADD CONSTRAINT "seat_allocation_requests_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "member_plan_enrollments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_allocation_requests" ADD CONSTRAINT "seat_allocation_requests_reviewed_by_admin_id_fkey" FOREIGN KEY ("reviewed_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_allocation_records" ADD CONSTRAINT "seat_allocation_records_request_id_fkey" FOREIGN KEY ("request_id") REFERENCES "seat_allocation_requests"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_allocation_records" ADD CONSTRAINT "seat_allocation_records_plan_id_fkey" FOREIGN KEY ("plan_id") REFERENCES "chit_plans"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seat_allocation_records" ADD CONSTRAINT "seat_allocation_records_approved_by_admin_id_fkey" FOREIGN KEY ("approved_by_admin_id") REFERENCES "admin_users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "support_tickets" ADD CONSTRAINT "support_tickets_member_id_fkey" FOREIGN KEY ("member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "admin_audit_logs" ADD CONSTRAINT "admin_audit_logs_admin_user_id_fkey" FOREIGN KEY ("admin_user_id") REFERENCES "admin_users"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

