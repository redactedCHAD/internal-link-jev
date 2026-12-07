"""Shared settings: loads .env next to the scripts, picks the Jev model."""
import os
from pathlib import Path

WORKDIR = Path(os.environ.get("JEV_WORKDIR") or Path.cwd())
_ENV = WORKDIR / ".env"
if _ENV.exists():
    for line in _ENV.read_text().splitlines():
        if "=" in line and not line.lstrip().startswith("#"):
            k, v = line.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip("'\""))

# Treg's Jev catalog route currently requires this pinned model identifier.
JEV_MODEL = os.environ.get("JEV_MODEL", "typesafe/jev-1.13")
