# RiverSSBank — Core foundation (sandbox only)

## Product direction

RiverSSBank is the proposed financial-services layer of the RiverSpend ecosystem. It groups the future RiverSpendCard programme, the Moneyload profile area, payment orchestration, customer-facing transaction history and a provider-neutral accounting ledger.

The name does not make RiverSpend a bank or a licensed payment institution. RiverSSBank is currently a software project and sandbox accounting model only.

## Existing foundation — do not duplicate

The repository already contains RiverPay Global, payment and treasury tables, payout/settlement controls, an admin overview, a checkout preparation path and test-only provider work. Continue from those assets. Do not create a second payment ledger, treasury, payout table family or parallel PSP integration.

RiverPay remains the provider orchestration and marketplace settlement layer. RiverSSBank is the product/domain layer for the future Moneyload and RiverSpendCard experience. They must share one canonical ledger and transaction identity.

## First implemented increment

- `lib/riverssbank/ledger.js` validates balanced journal proposals.
- Amounts are positive safe integers in currency minor units (for EUR, cents); floating-point values are rejected.
- Each journal has one currency, a reference and an idempotency key.
- Debit and credit totals must match exactly.
- Journal objects and postings are frozen after validation.
- Duplicate idempotency keys in a batch are rejected.
- The module is pure: it does not connect to Supabase, write database rows, create a customer balance, or move funds.

Run its tests with:

```sh
node --test tests/riverssbank-ledger.test.js
```

## Target architecture

1. **RiverSSBank Core** — identity-bound account references, product entitlements and transaction history. No independent bank account is implied.
2. **Moneyload** — future profile interface for viewing eligible balances and activity. Any real stored monetary value, issuance, redemption or transfer must be provided through an appropriately authorised institution and approved programme.
3. **RiverSpendCard** — future physical card programme with unique activation codes. A code is an activation credential, not money or proof of funds. Card issuance, loading, redemption, acceptance and chargeback rules depend on the contracted issuer/programme manager.
4. **RiverPay Bridge** — creates provider checkout intents and consumes verified provider events. Only provider-confirmed events can advance payment state.
5. **Ledger** — append-only, double-entry journal. Corrections use compensating entries; no silent edits. Payment, fulfilment and payout states remain separate.
6. **RiverSSAI controls** — initially read-only reporting and anomaly flags. No agent can issue cards, create balances, approve KYC, capture, refund, transfer or pay out.

## Non-negotiable safety boundaries

- No deposits, custody, pooling, safeguarding, stored value, cash redemption, customer-to-customer transfer, cash withdrawal or live card issuance in this repository increment.
- No PAN/CVV storage. Card data belongs only in a PCI-compliant issuer/provider flow.
- No provider secrets in source control, browser bundles, logs or chat.
- No client-supplied amount, currency, fee or balance is trusted.
- A local ledger entry is not evidence that funds exist or are available.
- Do not label the product a bank account or promise deposit protection.
- Do not activate real-money features until Italian/EU legal and regulatory counsel, the relevant competent authorities where required, an authorised issuer/EMI/PSP, tax/accounting advisers and security reviewers have approved the complete model.

A closed-loop voucher or gift-card structure is not automatically exempt from regulation. Its scope, acceptance network, redemption rights, distribution and value limits require a specific legal assessment.

## Next increments

1. Audit and map the existing RiverPay tables and state machines; identify the single source of truth.
2. Define account-reference and entitlement contracts without creating customer monetary balances.
3. Add database-level journal posting only after inspecting existing schema and proving atomicity, uniqueness and server-only access.
4. Add read-only transaction history for an authenticated test user.
5. Add a RiverSpendCard inventory/activation-code lifecycle as non-monetary test inventory only; activation must not load value.
6. Connect Moneyload UI to test entitlements and clearly labelled simulation records.
7. Add security, abuse, reconciliation and multi-user tests.
8. Conduct the legal/provider programme review before any real-value or live-card work.

## Current status

This is a first tested code increment, not a deployed service, bank, wallet, card programme or live payment system. No migration was applied, no production deployment was made, and no real data, credentials or funds were changed.
