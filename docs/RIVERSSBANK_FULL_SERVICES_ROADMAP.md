# RiverSSBank — Full Services Roadmap

## Product goal
RiverSSBank is the financial-services experience layer of RiverSpend. It must not represent itself as a bank, e-money institution, investment firm, card issuer, cash operator or insurer unless the relevant regulated entity and authorisations are in place.

## Service catalogue and activation gates

| Domain | Customer capability | Initial implementation | Live activation dependency |
|---|---|---|---|
| Income | Salary receipt, incoming SEPA transfers, instant transfers | Account-linking and status UI contract only | Partner bank/payment institution, IBAN/account services, inbound payment rails |
| Transfers | Ordinary and instant SEPA transfers; international remittance | Beneficiary and transfer-intent UX; no execution | Authorised payment provider, sanctions/AML screening, FX and fee disclosures |
| Bills | Utilities, payment notices, recurring payments, mortgage instalments | Bill list, due dates and reminder model | Payment initiation/bill-payment partner; mandate and consent handling |
| Cards | Virtual/physical RiverSpendCard, contactless, freeze/unfreeze | Card controls prototype only | Issuer/processor, scheme sponsorship, tokenisation and cardholder verification |
| Moneyload | Add funds to RiverMoney and top up RiverPay / RiverSpaceSignals | Service top-up intents; no stored monetary balance | PSP/acquirer and legally approved funds flow; ledger remains shared with RiverPay |
| Savings | Goals, digital passbooks and statements | Goals and non-cash demo ledger only | Deposit-taking bank partner for deposits/passbooks; clear ownership and safeguarding |
| Investments | Market quotes and portfolios; property and industry opportunities | Educational watchlists and delayed/sample quotes clearly labelled | Authorised investment firm/broker/custodian, suitability/appropriateness, disclosures and market-data licences |
| Cash | Cash withdrawal/deposit | Partner locator and eligibility UI placeholder | Contracted cash network/agent and regulated cash-in/out provider |
| International | Receive/send funds abroad, FX preview | Quote/transfer request UX only | Remittance/payment institution, supported corridors, FX pricing, AML/sanctions controls |
| Insurance | Life, motor, motorcycle, home, boat and other cover | Product catalogue and quote request | Licensed insurer/intermediary or registered distribution partner; demands-and-needs and policy disclosures |

## RiverSpend ecosystem top-ups
- RiverPay: route through the existing RiverPay integration; do not create a second PSP or ledger.
- RiverSpaceSignals: sell/activate a service entitlement, not a cash balance, unless a compliant payment flow is explicitly designed.
- RiverMoney: distinguish euro-denominated funds held by a partner from promotional/demo credits. Never label demo credits as withdrawable money.
- River Token (RT): keep the initial programme as non-purchasable, non-transferable, non-redeemable promotional points with no monetary value.

## Required shared architecture
1. Identity and access: verified customer identity, authentication, session controls and role separation.
2. Consent and mandates: explicit consent, revocation, timestamps and audit trail.
3. Partner registry: provider identity, permitted capabilities, jurisdictions, status and contract references.
4. Payment orchestration: call existing RiverPay; idempotency, status reconciliation and webhook verification.
5. Unified activity view: read-only aggregation of partner events; never invent a balance when partner data is unavailable.
6. Risk and compliance: KYC/AML and sanctions checks where applicable, fraud monitoring, complaints and dispute handling.
7. Disclosure layer: fees, FX rate, execution time, risks, eligibility and provider identity before confirmation.
8. Auditability: immutable event history, correlation IDs, operator actions and exportable receipts.

## Delivery sequence
- Phase A — product shell: service catalogue, eligibility states, education, quote/request forms, demo-only views and tests.
- Phase B — partner sandbox: one provider at a time; API contracts, test credentials, webhooks, reconciliation and failure handling.
- Phase C — controlled pilot: only after legal review, provider approval, security review and explicit go-live authorisation.
- Phase D — expansion: more providers, countries, products and channels after operational evidence.

## Non-negotiable safeguards
- No real deposits, salary credits, money transfers, cash operations, card issuance, investments or insurance binding from demo code.
- No customer funds or stored-value balances in client-side state or browser storage.
- No duplicated ledger: RiverPay remains the existing payment orchestration/ledger foundation unless an audited architecture decision says otherwise.
- No guaranteed investment return or misleading interest-rate display. Show source, timestamp, currency, fees and risk.
- No claim that a digital passbook is a bank deposit unless it is legally a deposit held by the named bank.
- No insurance policy is active until an authorised insurer confirms binding and policy documents are issued.
- No production credentials, customer data, database migrations, merge or deployment in this phase.
