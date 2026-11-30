"""RC440 adapter: NovaRiver lesson context to RiverSpendShop catalog boundary.

No network/database access is performed here. A catalog provider must be injected by
the host application; the adapter enforces opt-in, limits query fields, and rejects
untrusted/incomplete catalog results.
"""
from typing import Callable, Any
from river_sport_connect import SportProfile, build_shop_request, recommendation_policy

def build_context(profile: SportProfile, activity: str, user_query: str = "",
                 locale: str = "en", consent: bool = False) -> dict[str, Any]:
    request = build_shop_request(profile, activity, user_query, locale, consent)
    policy = recommendation_policy(request)
    return {"coach": "NovaRiver", "lesson_context": {
        "sport_id": profile.sport_id, "activity": activity.strip(), "locale": locale},
        "shop_policy": policy}

def recommend_from_provider(context: dict[str, Any],
                            provider: Callable[[dict[str, Any]], list[dict[str, Any]]] | None = None,
                            limit: int = 5) -> list[dict[str, Any]]:
    policy = context.get("shop_policy", {})
    if not policy.get("allow_catalog_search"):
        return []
    if provider is None:
        raise RuntimeError("consented catalog request requires a configured catalog provider")
    if not 1 <= limit <= 10:
        raise ValueError("limit must be between 1 and 10")
    query = {k: policy[k] for k in ("sport_id", "activity", "equipment_tags", "query", "locale")}
    results = provider(query)
    if not isinstance(results, list):
        raise TypeError("catalog provider must return a list")
    safe = []
    for item in results:
        if not isinstance(item, dict): continue
        if not item.get("id") or not item.get("title"): continue
        # Do not fabricate values; only surface catalog-provided fields.
        safe.append({k: item[k] for k in ("id", "title", "price", "currency", "stock", "url")
                    if k in item})
        if len(safe) >= limit: break
    return safe
