-- CreateEnum
CREATE TYPE "ExternalIdentityProvider" AS ENUM ('MAGIZH_SHOPPING');

-- CreateEnum
CREATE TYPE "ExternalLinkStatus" AS ENUM ('PENDING_APPROVAL', 'VERIFIED', 'REVOKED');

-- AlterEnum
ALTER TYPE "CommissionAdjustmentStatus" ADD VALUE 'CARRIED_FORWARD';

-- AlterTable
ALTER TABLE "chit_plans" ADD COLUMN     "additional_bidding_amount_paise" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "additional_bidding_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "referral_commission_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "referral_commission_rate_bps" INTEGER NOT NULL DEFAULT 200,
ADD COLUMN     "referral_cutoff_day" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "plan_versions" ADD COLUMN     "additional_bidding_amount_paise" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "additional_bidding_enabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "referral_commission_enabled" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "referral_commission_rate_bps" INTEGER NOT NULL DEFAULT 200,
ADD COLUMN     "referral_cutoff_day" INTEGER NOT NULL DEFAULT 15;

-- AlterTable
ALTER TABLE "referral_commission_ledger" ADD COLUMN     "cutoff_date_basis" TEXT NOT NULL DEFAULT 'ADMIN_APPROVAL_DATE_IST',
ADD COLUMN     "cutoff_day_applied" INTEGER NOT NULL DEFAULT 15,
ADD COLUMN     "payment_approved_at" TIMESTAMP(3),
ADD COLUMN     "payment_submitted_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "leader_installment_adjustments" ADD COLUMN     "carried_in_paise" BIGINT NOT NULL DEFAULT 0,
ADD COLUMN     "carried_out_paise" BIGINT NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "commission_adjustment_allocations" (
    "id" TEXT NOT NULL,
    "commission_ledger_id" TEXT NOT NULL,
    "leader_adjustment_id" TEXT NOT NULL,
    "leader_member_id" TEXT NOT NULL,
    "applied_paise" BIGINT NOT NULL,
    "idempotency_key" TEXT NOT NULL,
    "applied_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "commission_adjustment_allocations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "member_external_identities" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "provider" "ExternalIdentityProvider" NOT NULL DEFAULT 'MAGIZH_SHOPPING',
    "external_member_id" TEXT NOT NULL,
    "link_status" "ExternalLinkStatus" NOT NULL DEFAULT 'PENDING_APPROVAL',
    "linked_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMP(3),

    CONSTRAINT "member_external_identities_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sso_consumed_nonces" (
    "jti" TEXT NOT NULL,
    "provider" "ExternalIdentityProvider" NOT NULL DEFAULT 'MAGIZH_SHOPPING',
    "expires_at" TIMESTAMP(3) NOT NULL,
    "consumed_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "sso_consumed_nonces_pkey" PRIMARY KEY ("jti")
);

-- CreateIndex
CREATE UNIQUE INDEX "commission_adjustment_allocations_idempotency_key_key" ON "commission_adjustment_allocations"("idempotency_key");

-- CreateIndex
CREATE INDEX "commission_adjustment_allocations_leader_member_id_applied__idx" ON "commission_adjustment_allocations"("leader_member_id", "applied_at");

-- CreateIndex
CREATE UNIQUE INDEX "commission_adjustment_allocations_commission_ledger_id_lead_key" ON "commission_adjustment_allocations"("commission_ledger_id", "leader_adjustment_id");

-- CreateIndex
CREATE INDEX "member_external_identities_user_id_link_status_idx" ON "member_external_identities"("user_id", "link_status");

-- CreateIndex
CREATE UNIQUE INDEX "member_external_identities_provider_external_member_id_key" ON "member_external_identities"("provider", "external_member_id");

-- CreateIndex
CREATE UNIQUE INDEX "member_external_identities_user_id_provider_key" ON "member_external_identities"("user_id", "provider");

-- CreateIndex
CREATE INDEX "sso_consumed_nonces_expires_at_idx" ON "sso_consumed_nonces"("expires_at");

-- AddForeignKey
ALTER TABLE "commission_adjustment_allocations" ADD CONSTRAINT "commission_adjustment_allocations_commission_ledger_id_fkey" FOREIGN KEY ("commission_ledger_id") REFERENCES "referral_commission_ledger"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustment_allocations" ADD CONSTRAINT "commission_adjustment_allocations_leader_adjustment_id_fkey" FOREIGN KEY ("leader_adjustment_id") REFERENCES "leader_installment_adjustments"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "commission_adjustment_allocations" ADD CONSTRAINT "commission_adjustment_allocations_leader_member_id_fkey" FOREIGN KEY ("leader_member_id") REFERENCES "member_profiles"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "member_external_identities" ADD CONSTRAINT "member_external_identities_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Enforce active UTR uniqueness at PostgreSQL level (re-submission allowed only if previous submission was REJECTED)
CREATE UNIQUE INDEX IF NOT EXISTS "uq_payment_submissions_active_utr" ON "payment_submissions" (UPPER("utr_number")) WHERE "status" <> 'REJECTED';
