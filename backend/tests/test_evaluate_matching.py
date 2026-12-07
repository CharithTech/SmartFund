import math
from unittest import TestCase

from scripts.evaluate_matching import (
    build_dataset,
    calculate_metrics,
    ndcg_at_k,
    rank_candidates,
    validate_dataset,
)


class EvaluationMetricTests(TestCase):
    def test_ndcg_uses_all_labels_for_ideal_ranking(self):
        labels = {1: 2, 2: 0, 3: 1, 4: 0, 5: 0, 6: 2}
        ranked_ids = [2, 3, 1, 4, 5, 6]

        dcg_at_3 = 1 / math.log2(3) + 3 / math.log2(4)
        ideal_dcg_at_3 = 3 + 3 / math.log2(3) + 1 / math.log2(4)
        expected = dcg_at_3 / ideal_dcg_at_3

        self.assertAlmostEqual(ndcg_at_k(ranked_ids, labels, 3), expected)
        self.assertAlmostEqual(ndcg_at_k(ranked_ids, labels, 5), expected)

    def test_metrics_use_relevant_count_and_k_denominators(self):
        labels = {1: 2, 2: 0, 3: 1, 4: 0, 5: 0, 6: 2}
        result = calculate_metrics([2, 3, 1, 4, 5, 6], labels)

        self.assertEqual(result["candidate_count"], 6)
        self.assertEqual(result["relevant_candidate_count"], 3)
        self.assertEqual(result["precision_at_1"], 0)
        self.assertAlmostEqual(result["precision_at_3"], 2 / 3)
        self.assertAlmostEqual(result["precision_at_5"], 2 / 5)
        self.assertAlmostEqual(result["recall_at_3"], 2 / 3)
        self.assertAlmostEqual(result["recall_at_5"], 2 / 3)
        self.assertEqual(result["mrr"], 0.5)

    def test_dataset_has_distinct_requesters_and_candidate_profiles(self):
        summary = validate_dataset(build_dataset())

        self.assertEqual(summary["scenario_count"], 10)
        self.assertEqual(summary["distinct_requesters"], 10)
        self.assertEqual(summary["candidate_count"], 100)
        self.assertEqual(summary["distinct_candidate_profiles"], 100)
        self.assertEqual(
            summary["requester_sector_coverage"],
            ["AgriTech", "EdTech", "FinTech", "HealthTech", "SaaS"],
        )
        self.assertEqual(summary["relevance_grade_counts"], {"0": 50, "1": 30, "2": 20})
        self.assertEqual(
            summary["direction_counts"],
            {"startup-to-investor": 5, "investor-to-startup": 5},
        )

    def test_hybrid_ties_follow_production_sort_order(self):
        candidates = [
            {
                "candidate_id": 20,
                "ranking_score": 90.004,
                "compatibility_score": 70.0,
                "evidence_coverage": 90.0,
            },
            {
                "candidate_id": 4,
                "ranking_score": 90.003,
                "compatibility_score": 80.0,
                "evidence_coverage": 90.0,
            },
            {
                "candidate_id": 2,
                "ranking_score": 90.003,
                "compatibility_score": 80.0,
                "evidence_coverage": 90.0,
            },
            {
                "candidate_id": 1,
                "ranking_score": 90.003,
                "compatibility_score": 80.0,
                "evidence_coverage": 90.0,
            },
        ]

        ranked = rank_candidates("hybrid", candidates)

        self.assertEqual([item["candidate_id"] for item in ranked], [1, 2, 4, 20])
