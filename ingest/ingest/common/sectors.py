"""Sector and discipline classification — spec §8 relevance routing.

With eight known sectors this is a lookup, not machine learning. Rules are
(sector, CPV prefixes, keywords); a notice can match several sectors."""

import re

SECTOR_RULES: list[tuple[str, list[str], list[str]]] = [
    ("aviation",
     ["6342", "3496", "713221"],
     ["airport", "airfield", "terminal building", "runway", "aerodrome",
      "air traffic", "caa "]),
    ("rail",
     ["6021", "6321", "3494", "713224"],
     ["railway", "rail ", "station", "network rail", "tfl", "transport for london",
      "metro", "tram", "crossrail", "hs2", "rolling stock depot"]),
    ("energy",
     ["0931", "6511", "3112", "713231", "4523"],
     ["energy", "power station", "grid", "substation", "solar", "wind farm",
      "nuclear", "decommissioning", "hydrogen", "battery storage", "renewable"]),
    ("data_centres",
     ["4521320"],
     ["data centre", "data center", "datacentre", "hyperscale", "colocation",
      "server hall"]),
    ("education",
     ["8000", "802", "803", "804"],
     ["school", "university", "college", "campus", "education", "academy trust",
      "dfe ", "student accommodation", "sixth form"]),
    ("healthcare",
     ["8510", "331", "4521514"],
     ["hospital", "nhs", "health centre", "clinic", "healthcare", "surgery",
      "ward", "diagnostic", "procure23", "procure24"]),
    ("housing",
     ["4521100", "703"],
     ["housing", "residential", "homes england", "regeneration", "affordable homes",
      "build to rent", "estate renewal", "registered provider"]),
    ("civic",
     ["9231", "9251", "9252", "4521261"],
     ["civic", "town hall", "library", "museum", "gallery", "masterplan",
      "public realm", "cultural", "leisure centre", "community centre",
      "council office"]),
]

DISCIPLINE_RULES: list[tuple[str, list[str], list[str]]] = [
    ("architecture", ["71200", "712"], ["architect", "architectural"]),
    ("masterplanning", ["71400"], ["masterplan", "urban design", "framework plan"]),
    ("multidisciplinary_design", ["71300", "713"],
     ["multidisciplinary", "lead designer", "design team", "engineering services"]),
    ("landscape", ["71420"], ["landscape"]),
    ("interior", ["71220"], ["interior design", "fit-out", "fit out"]),
]


def _match(rules, text: str, cpvs: list[str]) -> list[str]:
    hits = []
    for name, prefixes, keywords in rules:
        if any(any(c.startswith(p) for p in prefixes) for c in cpvs):
            hits.append(name)
            continue
        for k in keywords:
            # Trailing space on a keyword ("rail ") means "match prefix of a
            # phrase"; otherwise require a full word so "station" does not
            # match "stationery".
            pattern = r"\b" + re.escape(k).replace(r"\ ", r"\s+")
            if k[-1].isalnum():
                pattern += r"\b"
            if re.search(pattern, text):
                hits.append(name)
                break
    return hits


def classify(title: str | None, description: str | None,
             cpv_codes: list[str] | None) -> tuple[list[str], list[str]]:
    text = f"{title or ''} {description or ''}".lower()
    cpvs = [c.strip() for c in (cpv_codes or []) if c]
    return (_match(SECTOR_RULES, text, cpvs),
            _match(DISCIPLINE_RULES, text, cpvs))
