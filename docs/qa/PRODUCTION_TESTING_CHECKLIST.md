# MAGIZH SMART CHIT — Production Admin & Member Testing Checklist

Execute this checklist on AIC CLOUD Staging prior to Production cutover (never use real member money during staging tests).

## A. Public Website & Standalone Access
- [ ] Open `https://magizhgroups.in/chit/` without logging in; verify Hero, Published Plans, How It Works, Benefits, Terms, Contact, and Member Login load cleanly with `0` console errors.
- [ ] Verify unpublished `DRAFT` plans do NOT appear on `/chit/plans`.
- [ ] Open a published plan's Full Details page and confirm month-by-month installment & prize schedule matches Admin configuration.
- [ ] Confirm zero Preview Demo banners or demo login buttons exist anywhere in the production build.

## B. Member Registration, Shopping ID Mapping & Admin Approval
- [ ] Submit a new Plan Activation registration (Name, Mobile, Town, Email, Password, Confirm Password, optional Referral ID, optional MAGIZH SHOPPING Member ID).
- [ ] Verify duplicate mobile, duplicate email, invalid referral ID, and duplicate Shopping Member ID are rejected cleanly (`400`/`409`).
- [ ] Confirm pending member **cannot** log into Member Portal (`403 ACCOUNT_PENDING_APPROVAL`).
- [ ] Log into Admin Portal (`/chit/admin/login`) → approve applicant → verify activation email arrives and Member can now log in with mobile + password.
- [ ] Verify rejected member cannot log in.
- [ ] Verify approved Member can request a second chit plan under the same account without creating a duplicate account.

## C. Plan Creation, Versioning & Per-Plan Settings
- [ ] Create Plan A with **Additional Bidding Amount = ON (`₹1,000`)** and **Referral Commission = ON (`2%`, Cut-off Day `15`)**; publish plan.
- [ ] Create Plan B with **Additional Bidding Amount = OFF** and **Referral Commission = OFF**; publish plan.
- [ ] Edit a published/enrolled plan → verify mandatory Change Reason creates **Version v2** without altering existing enrolled members' locked v1 schedule.

## D. Seat Allocation & Additional Bidding Member Display Rule
- [ ] Enroll Member 1 and Member 2 into Plan A (`₹5,000/month`, Additional Bidding ON `+₹1,000`).
- [ ] Admin approves Seat/Prize Allocation for **Member 1** in **Month 2**.
- [ ] Verify **Member 1** sees `₹5,000` for Months 1–2 and **`₹6,000`** combined total from Month 3 onwards across Member Dashboard, My Chit Plans, Plan Detail, Monthly Payment, and Payment Reminder emails — with **ZERO separate "Additional Bidding" line item**.
- [ ] Verify **Member 2** (same plan, no prize) continues seeing **`₹5,000`**.

## E. Payment Proof, UTR Uniqueness & Flat 2% Commission + Carry-Forward
- [ ] Member submits UPI payment screenshot (PNG/JPG/WebP/PDF ≤ 5 MB) + unique UTR; confirm spoofed `.exe` renamed `.png` is rejected (`400 INVALID_PROOF_FILE`).
- [ ] Confirm unauthenticated or cross-member request to `/member/payments/:id/proof` is denied (`401`/`404`).
- [ ] Confirm duplicate UTR submission is rejected (`409 DUPLICATE_UTR`).
- [ ] **Cut-Off Rule (`ADMIN_APPROVAL_DATE_IST`):** Submit on 14th, approve on **16th** (Cut-off 15) → verify Referral Commission = **`₹0` (`0%`)** and audit log records both submission & approval dates (IST).
- [ ] Approve `₹5,000` payment on or before Cut-off Day → verify flat **`2%` = `₹100`** credited to referrer and automatically deducted from referrer's next unpaid monthly installment (`Original − Deduction = Net Due`).
- [ ] Approve partial `₹3,000` payment on or before Cut-off Day → verify flat **`2%` = `₹60`**.
- [ ] Approve multiple qualifying referral payments exceeding leader's next monthly installment → verify Month N Net Due becomes `₹0` and exact surplus **automatically carries forward** to Month N+1 (`carriedInPaise` / `carriedOutPaise`), with zero duplicate deductions on replay.
- [ ] Reject a pending payment → verify **₹0** ledger entry and **₹0** commission created, and rejection email sent with Admin remarks.

## F. Security, Password Reset, Bank Encryption & Operations
- [ ] Member saves Bank Details → verify UI shows masked account number (`XXXXXX1234`) while PostgreSQL `account_number_encrypted` stores `enc:v1:...` AES-256-GCM ciphertext.
- [ ] Test Forgot Password → verify SMTP reset link arrives, resets password once, revokes old sessions, and rejects token reuse.
- [ ] Test Admin Password Change & Logout All Sessions → confirm old Admin cookies are invalidated immediately.
- [ ] Confirm `GET /chit/api/v1/auth/sso/status` reports `ssoEnabled: false` and `POST /chit/api/v1/auth/sso/exchange` returns `503 SSO_DISABLED` until separately configured.
- [ ] Run `scripts/backup-production.sh` and test restore on Staging DB.
