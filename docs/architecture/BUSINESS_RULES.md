# MAGIZH SMART CHIT — Business Rules Register (Confirmed vs Open)

> **Strict Policy:** Never invent, assume, or silently modify financial calculations. Every rule implemented in `shared/` and `server/` must trace to a **CONFIRMED** row in this document.

## 1. Confirmed Business Rules (Locked In)

| ID | Area | Confirmed Rule |
|---|---|---|
| **BR-01** | Public Discovery | Anyone can browse published chit plans and complete month-by-month installment & prize schedules without logging in. |
| **BR-02** | Registration & Approval | Activation form collects Full Name, Mobile Number, Town/City, Email, Password, Confirm Password, and optional Referral ID. Accounts remain `PENDING` until explicit Admin approval. Pending or rejected accounts cannot log into the Member Portal. |
| **BR-03** | Multi-Plan Membership | One approved Member account can activate and manage multiple chit plans independently, each with its own schedule, ledger, payment history, and outstanding balance. |
| **BR-04** | Manual UPI & Admin Verification | Member enters payment amount, opens UPI manually, uploads actual screenshot + UTR. UPI launch does NOT confirm payment. Official ledger updates occur ONLY upon server-side Admin approval inside an atomic, idempotent transaction. |
| **BR-05** | Commission Tiers (Q1) | Payment-sequence tiers (NOT referral-depth tiers): 1st eligible monthly payment = **2%** (`200 bps`), 2nd = **3%** (`300 bps`), 3rd and subsequent = **5%** (`500 bps`). |
| **BR-06** | 15th-of-Month Cut-Off (Q2) | The **15th of the month** is the monthly commission eligibility cut-off. Payments after the cut-off receive **0% commission**. Admin approval is mandatory before a payment is officially recognized. |
| **BR-07** | Same-Month Leader Deduction (Q3) | Eligible commission is deducted from the referring leader's same-month installment. UI and ledger must display **Original Installment**, **Commission Deduction**, and **Net Amount Due** separately (example: `₹6,600 − ₹132 = ₹6,468`). |
| **BR-08** | Plan Versioning | Modifying a published plan's financial schedule after members enroll must create a new version with audit metadata without silently modifying existing enrolled members' obligations. |
| **BR-09** | Seat / Prize Allocation Workflow (Q6) | Preserve the approved workflow: eligibility check → member request → admin review/approval/rejection → immutable allocation record & history. Zero invented random prize selection logic. |
| **BR-10** | Strict Project Isolation | Independent repository, database, authentication, storage, and deployment from Magizh Shopping / B5. Separate Staging and Production environments. |

## 2. Open Business Rules (Pending Explicit User Confirmation — DO NOT ASSUME)

| ID | Area | Open Clarification | Required Before |
|---|---|---|---|
| **Q1-Open** | Commission Sequence Scope | Count `1st (2%) → 2nd (3%) → 3rd+ (5%)` **per plan enrollment** or **per referred member**? | Phase 7 |
| **Q2-Open** | 15th Cut-Off Controlling Date | Does **member payment submission date** or **admin approval date** (IST) govern the 15th cut-off? | Phase 7 |
| **Q3-Open** | Leader Deduction Edge Cases | (a) Policy if monthly commission > leader's same-month installment (do NOT invent carry-forward/withdrawal). (b) Target plan when leader holds multiple active plans. (c) Leader active/non-defaulted eligibility condition. | Phase 7 |
| **Q4-Open** | Partial Payments | Are multiple partial payments permitted within one installment month, and if so, when does commission trigger? | Phase 6 / Phase 7 |
| **Q5-Open** | Member ID & Referral ID Format | Final approval for Member ID format (proposed `MG000001`) and Referral ID format. | Phase 3 |
| **Q6-Open** | Seat / Prize Allocation Rules | Exact eligibility criteria, multi-request selection/priority rules, and prize disbursement tracking fields. | Phase 8 |
| **Infra-Open** | Staging & Production Hosting | Preferred hosting platform for `magizhgroups.in/chit` (e.g., Node.js + PostgreSQL + S3/R2). | Phase 11 |
