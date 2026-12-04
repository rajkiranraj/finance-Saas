"""Create the local environment once. Existing environments are never replaced."""

import os
from pathlib import Path
import secrets

root = Path(__file__).resolve().parents[1]
target = root / ".env"
env = (
    (root / ".env.example")
    .read_text()
    .replace(
        "DJANGO_SECRET_KEY=\n", "DJANGO_SECRET_KEY=" + secrets.token_urlsafe(60) + "\n"
    )
)
try:
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
except FileExistsError:
    print(f"Reusing existing {target.name}")
else:
    with os.fdopen(fd, "w") as f:
        f.write(env)
    print(f"Created private {target.name}")
