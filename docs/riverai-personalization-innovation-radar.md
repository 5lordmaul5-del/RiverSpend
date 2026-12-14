# RiverAI Personalization & Innovation Radar

## Personalization
- Shared recommendation primitives for ScrollChat, RiverSpend Social Network, RiverSpendShop and RS Spons.
- Personalization is opt-in. The database preference defaults to `enabled = false`.
- Only first-party interaction signals are recorded: impressions, watch/skip, likes, comments, follows, saves, hides, searches, product views, purchases and ad clicks.
- No cross-site tracking, fingerprinting, private messages, sensitive-trait inference or collection from other platforms.
- Users can choose balanced, explore or focused ranking and mute categories.
- Recommendations are ranking suggestions, not guarantees; each product surface must preserve user controls and a non-personalized fallback.

## Innovation Radar
- Research only public, attributable material: official product blogs, public release notes, public press announcements and public documentation.
- Findings enter `pending_review`; no automatic code copying, deployment, account access or production changes.
- RiverSSAI can summarize the public capability, identify the user problem and prepare an original implementation proposal.
- Human review must confirm originality, licensing, privacy, security, accessibility and product value before a prototype is adopted.

## Delivery sequence
1. Add privacy-first schema and deterministic recommendation/radar primitives.
2. Connect ScrollChat preferences and signals, then test ranking against a non-personalized baseline.
3. Reuse the engine for Social Network, Shop and RS Spons with separate surface controls.
4. Add the public-source radar collector and review dashboard.
5. Evaluate relevance, diversity, user controls, ad transparency and performance before release.

This branch adds the foundational schema and reusable modules only. It does not apply migrations to any Supabase project.
