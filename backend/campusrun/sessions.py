"""Per-visitor simulation state. Every browser tab gets its own World, keyed by the X-Sim-Session header (a random id
the app makes), so visitors never see each other's carts or orders. Sessions live in this process's memory only:
they expire after a few idle hours and the oldest are dropped when there are too many. Gunicorn runs one worker
process (with threads) so every request of a visitor reaches the same memory."""
import re
import threading
import time
from collections import OrderedDict

from .simclock import DEFAULT_NOW
from .world import World

SESSION_ID = re.compile(r"^[A-Za-z0-9_-]{8,64}$")


class Session:
    __slots__ = ("world", "lock", "created", "touched")

    def __init__(self):
        self.world = World()
        self.lock = threading.Lock()       # one tool call at a time per World, like the single-threaded browser
        self.created = time.time()
        self.touched = time.monotonic()

    def virtual_now(self):
        """The demo clock for clients that send no X-Sim-Now: starts at the demo moment and runs in real time."""
        return DEFAULT_NOW + int((time.time() - self.created) * 1000)


class SessionStore:
    def __init__(self, ttl_seconds=6 * 3600, max_sessions=2000):
        self.ttl, self.max = ttl_seconds, max_sessions
        self._items = OrderedDict()
        self._lock = threading.Lock()
        self._last_sweep = time.monotonic()

    def get(self, sid):
        """(session, created_now) for a valid session id."""
        now = time.monotonic()
        with self._lock:
            if now - self._last_sweep > 60:
                self._sweep(now)
            s = self._items.get(sid)
            if s is not None and now - s.touched > self.ttl:
                del self._items[sid]
                s = None
            created = s is None
            if created:
                s = self._items[sid] = Session()
                while len(self._items) > self.max:
                    self._items.popitem(last=False)
            else:
                self._items.move_to_end(sid)
            s.touched = now
            return s, created

    def drop(self, sid):
        with self._lock:
            self._items.pop(sid, None)

    def __len__(self):
        with self._lock:
            return len(self._items)

    def _sweep(self, now):
        self._last_sweep = now
        for sid in [k for k, v in self._items.items() if now - v.touched > self.ttl]:
            del self._items[sid]
