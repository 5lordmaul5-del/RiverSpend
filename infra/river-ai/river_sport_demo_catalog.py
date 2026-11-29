"""RC441 — local/demo catalog provider for sport-to-shop integration.

This provider only reads an explicitly supplied in-memory catalog list (e.g. a
sanitized fixture). It does not fetch network data, query production DBs, or
access secrets. Replace/extend it only behind an authorized live provider.
"""
from typing import Any
from river_sport_shop_adapter import recommend_from_provider

def demo_catalog_provider(catalog: list[dict[str, Any]]):
    def provider(query: dict[str, Any]) -> list[dict[str, Any]]:
        terms = [str(query.get("sport_id", "")).lower(),
                 str(query.get("activity", "")).lower()]
        terms.extend(str(t).lower() for t in query.get("equipment_tags", []))
        terms.extend(str(query.get("query", "")).lower().split())
        terms = [t for t in terms if t and len(t) > 2]
        matches = []
        for product in catalog:
            haystack = " ".join(str(product.get(k, "")) for k in
                                ("title", "description", "category", "tags")).lower()
            if any(term in haystack for term in terms):
                matches.append(product)
        return matches
    return provider

def search_demo_catalog(context: dict[str, Any], catalog: list[dict[str, Any]],
                        limit: int = 5) -> list[dict[str, Any]]:
    return recommend_from_provider(context, demo_catalog_provider(catalog), limit)
