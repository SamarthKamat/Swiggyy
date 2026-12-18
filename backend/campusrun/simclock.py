"""The prototype's virtual clock, in IST. The browser owns the timeline (the demo can fast-forward a run), so every
MCP request carries the visitor's virtual time in the X-Sim-Now header; these helpers do the same maths as
frontend/src/lib/clock.js."""
from datetime import datetime, timezone

IST_MS = int(5.5 * 3600 * 1000)
DEFAULT_NOW = 1797602500000  # 2026-12-18 19:31:40 IST, the demo's starting moment


def ist_parts(t):
    d = datetime.fromtimestamp((t + IST_MS) / 1000, tz=timezone.utc)
    return {"h": d.hour, "m": d.minute, "s": d.second, "day": (d.weekday() + 1) % 7, "date": d.day, "month": d.month - 1}


def today_at(now, h, m):
    """Epoch ms for today's IST time hh:mm (clock.todayAt)."""
    p = ist_parts(now)
    return now - ((p["h"] * 60 + p["m"]) * 60 + p["s"]) * 1000 - (now % 1000) + (h * 60 + m) * 60000
