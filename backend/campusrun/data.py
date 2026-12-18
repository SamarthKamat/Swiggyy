"""Fictional North Goa demo data, loaded from data/goa.json (generated from frontend/src/data/goa.js)."""
import json
from pathlib import Path

_RAW = json.loads((Path(__file__).parent / "data" / "goa.json").read_text(encoding="utf-8"))

PLACES = _RAW["PLACES"]
ADDRESSES = _RAW["ADDRESSES"]
STUDENT = _RAW["STUDENT"]
POD_MEMBERS = _RAW["POD_MEMBERS"]
RESTAURANTS = _RAW["RESTAURANTS"]
PRODUCTS = _RAW["PRODUCTS"]
DINEOUT = _RAW["DINEOUT"]
EVENTS = _RAW["EVENTS"]
RUN_SLOTS = _RAW["RUN_SLOTS"]
RUN_TIMING = _RAW["RUN_TIMING"]
RUN_STAGE_P = _RAW["RUN_STAGE_P"]

RESTAURANT_BY_ID = {r["id"]: r for r in RESTAURANTS}
ITEM_BY_ID = {i["id"]: {**i, "restaurantId": r["id"]} for r in RESTAURANTS for c in r["menu"] for i in c["items"]}
PRODUCT_BY_SPIN = {p["spinId"]: p for p in PRODUCTS}


def run_stage_at(p):
    sp = RUN_STAGE_P
    if p < sp["PREPARING"]:
        return "CUTOFF"
    if p < sp["AT_HUB"]:
        return "PREPARING"
    if p < sp["ON_THE_WAY"]:
        return "AT_HUB"
    if p < sp["AT_SHELF"]:
        return "ON_THE_WAY"
    return "AT_SHELF"
