import tempfile
from pathlib import Path
from types import SimpleNamespace
from unittest import TestCase

from app.core.config import settings
from app.services.gemini_explanations import (
    ExplanationCache,
    evidence_fingerprint,
    sanitize_evidence,
    deterministic_explanation,
    generate_explanation,
)
from app.services.matching import SCORING_VERSION
from app.vector.chroma_client import chroma_client_manager
from app.vector.embedding_store import EmbeddingStore


class ChromaPersistenceTests(TestCase):
    def setUp(self):
        self.old_chroma_enabled = settings.chroma_enabled
        self.old_persist_directory = settings.chroma_persist_directory
        self.temp_dir = tempfile.TemporaryDirectory(ignore_cleanup_errors=True)
        settings.chroma_enabled = True
        settings.chroma_persist_directory = self.temp_dir.name
        chroma_client_manager._client = None
        chroma_client_manager.available = False
        chroma_client_manager._collections = {}

    def tearDown(self):
        chroma_client_manager._client = None
        chroma_client_manager.available = False
        settings.chroma_enabled = self.old_chroma_enabled
        settings.chroma_persist_directory = self.old_persist_directory
        self.temp_dir.cleanup()

    def test_real_persistence_duplicate_safe_and_reopen(self):
        store = EmbeddingStore()
        text = "FinTech. Digital payments."
        embedding = [0.01] * 384
        self.assertTrue(store.upsert("startup", 42, text, embedding))
        self.assertEqual(store.count("startup"), 1)
        retrieved = store.get("startup", 42, text)
        self.assertIsNotNone(retrieved)
        self.assertEqual(len(retrieved), 384)

        chroma_client_manager._client = None
        reopened = EmbeddingStore()
        self.assertTrue(reopened.upsert("startup", 42, text, embedding))
        self.assertEqual(reopened.count("startup"), 1)
        self.assertIsNotNone(reopened.get("startup", 42, text))

    def test_invalid_vector_and_stale_fingerprint_rejected(self):
        store = EmbeddingStore()
        text = "Original startup text"
        self.assertTrue(store.upsert("startup", 7, text, [0.1] * 384))
        self.assertIsNone(store.get("startup", 7, "Changed startup text"))
        self.assertIsNone(store.valid_embedding([0.1] * 383))
        self.assertIsNone(store.valid_embedding([float("nan")] * 384))

    def test_no_raw_profile_text_is_sent_as_a_document(self):
        store = EmbeddingStore()
        text = "private-description-that-must-not-be-stored"
        store.upsert("investor", 9, text, [0.2] * 384)
        collection = store._collection("investor")
        data = collection.get(ids=["investor:9"], include=["documents", "metadatas"])
        documents = data.get("documents") or []
        self.assertNotIn(text, " ".join(document for document in documents if document))


class GeminiSafeguardTests(TestCase):
    def setUp(self):
        self.old_enabled = settings.gemini_enabled
        self.old_key = settings.gemini_api_key
        settings.gemini_enabled = False
        settings.gemini_api_key = ""

    def tearDown(self):
        settings.gemini_enabled = self.old_enabled
        settings.gemini_api_key = self.old_key

    def test_sanitized_payload_contains_only_allowlisted_evidence(self):
        result = {
            "evidence_coverage": 75,
            "factors": [
                {"factor": "sector", "status": "compatible", "score": 1.0, "explanation": "Raw private explanation"},
                {"factor": "email", "status": "compatible", "score": 1.0},
            ],
        }
        payload = sanitize_evidence("startup", "investor", result)
        self.assertEqual(payload["factors"][0]["factor"], "sector")
        self.assertNotIn("email", payload)
        self.assertNotIn("private", str(payload))
        self.assertNotEqual(evidence_fingerprint(payload), "")

    def test_deterministic_fallback(self):
        payload = {
            "requester_role": "investor",
            "candidate_role": "startup",
            "evidence_coverage": 25,
            "factors": [{"factor": "stage", "status": "unknown", "score": None}],
        }
        response = generate_explanation(1, 2, "investor", "startup", {
            "evidence_coverage": 25,
            "factors": [{"factor": "stage", "status": "unknown", "score": None}],
        })
        self.assertEqual(response["explanation_source"], "deterministic")
        self.assertTrue(response["limitations"])
        self.assertTrue(response["suggested_questions"])

    def test_bounded_cache_and_evidence_fingerprint_invalidation(self):
        cache = ExplanationCache(max_entries=2, ttl_seconds=60)
        first = {"explanation_source": "gemini", "summary": "First"}
        cache.put("requester:1:candidate:2:evidence:A", first)
        self.assertEqual(
            cache.get("requester:1:candidate:2:evidence:A"),
            first,
        )
        cache.put("requester:1:candidate:2:evidence:B", {"summary": "Stale"})
        cache.put("requester:2:candidate:2:evidence:A", {"summary": "Other account"})
        self.assertIsNone(cache.get("requester:1:candidate:2:evidence:A"))
        payload_a = sanitize_evidence("startup", "investor", {
            "evidence_coverage": 50,
            "factors": [{"factor": "sector", "status": "compatible", "score": 1.0}],
        })
        payload_b = sanitize_evidence("startup", "investor", {
            "evidence_coverage": 50,
            "factors": [{"factor": "sector", "status": "partial", "score": 0.5}],
        })
        self.assertNotEqual(evidence_fingerprint(payload_a), evidence_fingerprint(payload_b))
