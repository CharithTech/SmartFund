from __future__ import annotations

import threading

from app.core.config import settings


class ChromaClientManager:
    def __init__(self) -> None:
        self._client = None
        self._lock = threading.Lock()
        self.available = False

    def get_client(self):
        if self._client is not None:
            return self._client
        if not settings.chroma_enabled:
            return None
        with self._lock:
            if self._client is not None:
                return self._client
            try:
                import chromadb

                self._client = chromadb.PersistentClient(path=settings.chroma_persist_directory)
                self.available = True
            except Exception:
                self._client = None
                self.available = False
        return self._client


chroma_client_manager = ChromaClientManager()
