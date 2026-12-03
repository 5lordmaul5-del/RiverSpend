# RSSUniverse — Product and integration blueprint

## Purpose
RSSUniverse is the unified discovery and navigation layer for RiverSpend's digital ecosystem. It is a portal, not a replacement for the apps, their services, their data stores, or their security boundaries.

## Product principles
- One coherent entry point; each world retains its own service boundary and owner.
- Shared navigation and visual identity, with deep links to existing applications.
- Clear service status: available, preview, partner-dependent, or planned.
- Identity can be shared only through a secure, consent-based identity service; no implicit cross-app access.
- Accessibility, mobile-first layouts, localisation and transparent privacy controls.
- No central superuser access to private customer content by virtue of the portal.

## Worlds
- Commerce: RiverSpendShop, RS Local, sellers and marketplace services.
- Financial services: RiverSSBank, RiverMoney, RiverPay and RiverSpendCard (partner and regulatory gates apply).
- Trust and operations: Shield, Box, Fortress, Recovery and PanelControl.
- Communication and community: RiverSpaceSignals and RiverSpend Social.
- Intelligence and knowledge: RiverSSAI / Nova and RiverSpend Oracle.
- Experiences and media: Park, Streaming, Music and SoundStudio.
- Sustainability and loyalty: Ecology and Fidelity.

## Architecture
1. RSSUniverse frontend: catalogue, search, categories, favourites and deep links.
2. App registry: stable app ID, display name, route, icon, owner, lifecycle status, supported locales and required permissions.
3. Identity broker: OIDC/OAuth-compatible SSO only when configured with secure server-side sessions and explicit consent.
4. Entitlement service: feature access and subscription status; never trust client-provided roles or plan names.
5. Event integration: signed webhooks and versioned contracts; avoid direct coupling to private app databases.
6. Observability: service health and maintenance status without exposing secrets or customer data.
7. Governance: per-world data ownership, least privilege, audit logs, retention and deletion policies.

## Status model
- available: route and core feature have been verified.
- preview: visible prototype, not a production service.
- partner_required: service needs a regulated or commercial provider.
- planned: concept only; no functioning route is promised.

## Delivery sequence
- Phase 1: portal page and catalogue, manually curated deep links, mobile responsive layout.
- Phase 2: central app registry and automated route/health checks.
- Phase 3: consent-based SSO and entitlements after security design and threat modelling.
- Phase 4: cross-app workflows through versioned APIs, audit trails and user-controlled permissions.

## Safety and scope
- The portal does not grant itself access to user accounts, messages, money, investments, insurance or admin functions.
- No global admin credential, cross-tenant database access or unrestricted AI agent permissions.
- RiverSSBank regulated functions remain subject to authorised partners and legal review.
- No production credentials, database migrations, customer data changes, deployment or merge in this increment.
