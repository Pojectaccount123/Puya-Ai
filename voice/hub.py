"""Use a model that is already downloaded without touching the network.

After the first run the three models sit in the local Hugging Face cache. Asking the Hub about them
anyway makes an offline computer wait through several retries per model before it falls back to the
cache, so we look at the cache first and only go online when something is missing.
"""
from __future__ import annotations

import os
from pathlib import Path


def local_or_repo(repo: str, need: tuple[str, ...], patterns: list[str] | None = None) -> str:
    """The folder of a complete local copy of `repo`, or `repo` itself (which downloads it).

    `patterns` are the files the app downloads (all of them when None); `need` are files that must be there.
    """
    if os.path.isdir(repo):
        return repo
    try:
        from huggingface_hub import snapshot_download
        folder = Path(snapshot_download(repo, allow_patterns=patterns, local_files_only=True))
    except Exception:
        return repo
    return str(folder) if all((folder / f).exists() for f in need) else repo
