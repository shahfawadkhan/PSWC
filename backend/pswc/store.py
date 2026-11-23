"""In-memory store of uploaded datasets (lost on restart)."""
import threading
import uuid
from collections import OrderedDict
from .config import MAX_DATASETS

DATA = OrderedDict()   # id -> {"raw", "clean", "mask", "kind", ...}
LOCK = threading.Lock()   # the server handles requests in parallel threads


class NotFound(LookupError):
    """Asked for a dataset that is no longer in memory."""


def put(entry):
    i = uuid.uuid4().hex[:8]
    with LOCK:
        DATA[i] = entry
        while len(DATA) > MAX_DATASETS:
            DATA.popitem(last=False)
    return i


def get(i):
    with LOCK:
        if i not in DATA:
            raise NotFound("Dataset not found (the server may have restarted). Upload again.")
        return DATA[i]
