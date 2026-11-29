"""RC439 — River Sport Connect contract and catalog foundation.

Provider-neutral metadata for worldwide sports, training and optional commerce links.
This is a taxonomy/contract foundation, not an exhaustive sport database or an active
product recommender. Recommendations must be grounded in a connected catalog.
"""
from dataclasses import dataclass, asdict
from typing import Any

SPORT_CATEGORIES = [
    "team_sports", "individual_sports", "combat_sports", "racket_sports",
    "aquatic_sports", "athletics", "winter_sports", "cycling", "motorsports",
    "gymnastics", "fitness_strength", "dance_sport", "outdoor_adventure",
    "precision_sports", "adaptive_sports", "traditional_sports", "esports",
]

@dataclass
class SportProfile:
    sport_id: str
    display_name: str
    category: str
    aliases: list[str]
    equipment_tags: list[str]
    training_topics: list[str]
    languages: list[str] | None = None
    age_scope: str = "all_ages_with_appropriate_safety"
    safety_notes: list[str] | None = None

@dataclass
class SportShopRequest:
    sport_id: str
    activity: str
    equipment_tags: list[str]
    user_query: str = ""
    locale: str = "en"
    consented_to_shop_link: bool = False

def validate_profile(profile: SportProfile) -> dict[str, Any]:
    if not profile.sport_id.strip() or not profile.display_name.strip():
        raise ValueError("sport_id and display_name are required")
    if profile.category not in SPORT_CATEGORIES:
        raise ValueError("unsupported sport category")
    return asdict(profile)

def build_shop_request(profile: SportProfile, activity: str, query: str = "",
                       locale: str = "en", consent: bool = False) -> SportShopRequest:
    if not activity.strip():
        raise ValueError("activity is required")
    return SportShopRequest(
        sport_id=profile.sport_id,
        activity=activity.strip(),
        equipment_tags=list(profile.equipment_tags),
        user_query=query.strip(),
        locale=locale,
        consented_to_shop_link=consent,
    )

def recommendation_policy(request: SportShopRequest) -> dict[str, Any]:
    """Explicit opt-in; catalog availability and price must be fetched downstream."""
    return {
        "allow_catalog_search": request.consented_to_shop_link,
        "sport_id": request.sport_id,
        "activity": request.activity,
        "equipment_tags": request.equipment_tags,
        "query": request.user_query,
        "locale": request.locale,
        "must_use_live_catalog": True,
        "must_not_invent_products_prices_or_stock": True,
        "must_exclude_unsafe_or_inappropriate_items": True,
    }
