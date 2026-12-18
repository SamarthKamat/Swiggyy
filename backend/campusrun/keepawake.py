"""Keep a free Render instance awake during the hours people use the prototype.

Render's free plan stops a web service after 15 minutes without inbound requests; the next visitor then waits for a
cold start, which can take a minute and, now and then, fails. While the service is up, a background thread asks the
service's own public URL for /api/health every 10 minutes. That request arrives through Render's proxy, so it counts
as inbound traffic. It only pings within the UTC hours of CAMPUSRUN_KEEP_AWAKE_UTC (default 1-19, which is
6:30 AM to 1:30 AM India time). That uses about 590 of the 750 free instance hours a Render workspace gets each
month; "0-23" keeps it up all day and night.

It runs only where the public URL is known: Render sets RENDER_EXTERNAL_URL; elsewhere set CAMPUSRUN_KEEP_AWAKE_URL.
CAMPUSRUN_KEEP_AWAKE=0 turns it off. It cannot start a stopped instance: the first visit of the day, or the GitHub
Actions job in .github/workflows/keep-warm.yml, does that.
"""
import datetime as dt
import logging
import os
import threading
import urllib.request

DEFAULT_HOURS = "1-19"
INTERVAL_S = 600
log = logging.getLogger("campusrun.keepawake")
_lock = threading.Lock()
_thread = None


def parse_hours(spec):
    """'1-19' -> {1, ..., 19}; '22-3' wraps past midnight; '0-5,18-23' joins ranges; '' means every hour."""
    spec = (spec or "").strip()
    if not spec:
        return set(range(24))
    hours = set()
    for part in spec.split(","):
        first, _, last = part.strip().partition("-")
        a, b = int(first), int(last or first)
        if not (0 <= a <= 23 and 0 <= b <= 23):
            raise ValueError(f"hours must be 0-23: {spec!r}")
        h = a
        hours.add(h)
        while h != b:
            h = (h + 1) % 24
            hours.add(h)
    return hours


def start(url=None, hours=None, interval=INTERVAL_S):
    """Start the keep-awake thread once per process. Returns the thread, or None when it does not apply."""
    global _thread
    if os.environ.get("CAMPUSRUN_KEEP_AWAKE", "1").strip().lower() in ("0", "false", "no", "off"):
        return None
    url = url or os.environ.get("CAMPUSRUN_KEEP_AWAKE_URL") or os.environ.get("RENDER_EXTERNAL_URL")
    if not url:
        return None
    spec = os.environ.get("CAMPUSRUN_KEEP_AWAKE_UTC", DEFAULT_HOURS) if hours is None else hours
    try:
        active = parse_hours(spec)
    except ValueError:
        log.warning("keep-awake: cannot read CAMPUSRUN_KEEP_AWAKE_UTC=%r, using %s", spec, DEFAULT_HOURS)
        spec, active = DEFAULT_HOURS, parse_hours(DEFAULT_HOURS)
    target = url.rstrip("/") + "/api/health"

    stop = threading.Event()

    def loop():
        while not stop.wait(interval):
            if dt.datetime.now(dt.timezone.utc).hour not in active:
                continue
            try:
                req = urllib.request.Request(target, headers={"User-Agent": "campusrun-keep-awake"})
                with urllib.request.urlopen(req, timeout=30) as resp:
                    resp.read(512)
            except Exception as e:  # a failed ping is retried at the next interval
                log.warning("keep-awake: %s failed: %s", target, e)

    with _lock:
        if _thread is not None:
            return None
        _thread = threading.Thread(target=loop, name="keep-awake", daemon=True)
        _thread.stop = stop   # set() ends the loop (tests)
        _thread.start()
    print(f"keep-awake: pinging {target} every {interval} s during UTC hours {spec}", flush=True)
    return _thread
