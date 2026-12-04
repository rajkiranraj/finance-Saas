"""Container readiness using a private host and the trusted gateway protocol."""

import os
import urllib.request

req = urllib.request.Request(
    "http://127.0.0.1:8000/api/v1/health/ready/",
    headers={
        "Host": "backend",
        "X-Forwarded-Proto": "https" if os.getenv("APP_MODE") == "cloud" else "http",
    },
)
with urllib.request.urlopen(req, timeout=4) as response:
    if response.status != 200:
        raise SystemExit(1)
