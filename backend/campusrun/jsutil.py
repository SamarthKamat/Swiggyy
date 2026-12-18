"""Small helpers that keep the Python MCP servers byte-for-byte faithful to the original JavaScript simulation."""
import json
import math
import re


class _Undefined:
    """JavaScript `undefined`: a key holding it is dropped from JSON, exactly like JSON.stringify does."""

    _instance = None

    def __new__(cls):
        if cls._instance is None:
            cls._instance = super().__new__(cls)
        return cls._instance

    def __bool__(self):
        return False

    def __repr__(self):
        return "UNDEF"


UNDEF = _Undefined()


def get(obj, key):
    """obj[key] with JavaScript semantics: a missing key reads as UNDEF (dropped from JSON), not None (null)."""
    return obj.get(key, UNDEF) if isinstance(obj, dict) else UNDEF


def strip_undef(value):
    """Make a value serialise like JSON.stringify: UNDEF keys are dropped (null inside lists), integral floats print
    without ".0" (JavaScript has one number type) and NaN or Infinity become null."""
    if isinstance(value, dict):
        return {k: strip_undef(v) for k, v in value.items() if v is not UNDEF}
    if isinstance(value, (list, tuple)):
        return [None if v is UNDEF else strip_undef(v) for v in value]
    if isinstance(value, float):
        if math.isnan(value) or math.isinf(value):
            return None
        if value.is_integer() and abs(value) < 2 ** 53:
            return int(value)
    return value


def dumps(value):
    """JSON.stringify(value): compact separators, non-ASCII kept as-is (₹, ·, –)."""
    return json.dumps(strip_undef(value), separators=(",", ":"), ensure_ascii=False)


def js_round(x):
    """Math.round: halves round up (Python's round() rounds halves to even)."""
    return int(math.floor(x + 0.5))


def truthy(v):
    """JavaScript truthiness (empty lists and dicts are truthy in JS)."""
    if v is None or v is UNDEF or v is False:
        return False
    if isinstance(v, (int, float)) and not isinstance(v, bool):
        return v != 0 and not (isinstance(v, float) and math.isnan(v))
    if isinstance(v, str):
        return v != ""
    return True


def or_(v, default):
    """v || default"""
    return v if truthy(v) else default


_WORDS = re.compile(r"\W+", re.ASCII)   # JavaScript's \W is ASCII-only
_SPACES = re.compile(r"\s+")


def split_words(s):
    """s.split(/\\W+/)"""
    return _WORDS.split(s)


def split_spaces(s):
    """s.split(/\\s+/)"""
    return _SPACES.split(s)


def js_str(v):
    """String(v) inside a template literal: undefined -> 'undefined', null -> 'null', booleans lower-case."""
    if v is UNDEF:
        return "undefined"
    if v is None:
        return "null"
    if v is True:
        return "true"
    if v is False:
        return "false"
    if isinstance(v, float) and v.is_integer():
        return str(int(v))
    return str(v)


def num(v):
    """Number(v), for comparisons such as `quantity > 0` (strings and booleans coerce; anything else is NaN)."""
    if isinstance(v, bool):
        return 1 if v else 0
    if isinstance(v, (int, float)):
        return v
    if v is None:
        return 0
    if isinstance(v, str):
        try:
            return float(v.strip()) if v.strip() else 0
        except ValueError:
            return math.nan
    return math.nan


def lookup(table, key):
    """table[key] for a JavaScript object used as a map: keys are strings, anything else misses."""
    return table.get(key) if isinstance(key, str) else None


def lower(v):
    """v.toLowerCase() for the string arguments the tools search on."""
    return v.lower() if isinstance(v, str) else js_str(v).lower()
