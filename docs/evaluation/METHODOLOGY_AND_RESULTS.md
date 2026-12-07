# Synthetic matching evaluation: version 2

## Purpose and limitations

This reproducible evaluation compares ranking behavior on authored synthetic
profiles. It is a diagnostic of the implemented scoring methods, not
real-world ground truth, a forecast of investment success, or evidence of
statistical significance. The cases were authored rather than independently
adjudicated. Results must not be generalized to actual startup/investor
populations.

The original v1 dataset and results are preserved as historical evidence:

- [v1 dataset](synthetic_matching_dataset.json)
- [v1 results](synthetic_matching_results.json)

The v1 artifact reused profile templates across scenarios, assigned labels
using variant position, and calculated NDCG's ideal ranking from only retrieved
labels. Its original scores are not silently replaced. The v2 results correct
the dataset design, use labels written before ranking, and compute IDCG from
all relevance labels in each scenario.

## Version 2 artifacts and reproduction

- Dataset: [synthetic_matching_dataset_v2.json](synthetic_matching_dataset_v2.json)
- Results, including every scenario/method: [synthetic_matching_results_v2.json](synthetic_matching_results_v2.json)
- Runner: [backend/scripts/evaluate_matching.py](../../backend/scripts/evaluate_matching.py)
- Focused metric tests: [backend/tests/test_evaluate_matching.py](../../backend/tests/test_evaluate_matching.py)

Run from the project root using the backend virtual environment:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
$env:HF_HUB_OFFLINE = "1"
python scripts\evaluate_matching.py
```

The runner constructs and validates the dataset, writes the dataset artifact
before scoring, then loads the local model. It uses actual
`sentence-transformers/all-MiniLM-L6-v2` embeddings (384 dimensions), not a
mocked semantic scorer. The output includes scenario-level metrics and score
details as well as aggregate values.

## Dataset and label rubric

There are 10 distinct requesters, 100 distinct candidate configurations, and
10 candidates per requester. Five scenarios run startup-to-investor and five
run investor-to-startup. Requesters span FinTech, HealthTech, EdTech,
AgriTech, and SaaS; four funding stages and four geographies are represented.
Profiles vary descriptions, preferences, financial ranges, and optional-field
availability.

Each scenario includes these business-fit cases: strong overall alignment;
partial funding; sector mismatch; funding-stage mismatch; financial
incompatibility; geographic mismatch; missing optional evidence; unverified
currency; strong semantic language with weak structured fit; and strong
structured fit with weak semantic language.

Labels are authored before rankings and use no matching scores:

| Grade | Meaning |
|---:|---|
| 0 | An explicit sector, stage, financial, or geographic conflict outweighs semantic wording. |
| 1 | Plausible but partial/incomplete, with no decisive contradiction; partial funding, absent optional evidence, or unverified currency lowers certainty. |
| 2 | Strong verified sector, stage, geographic, and financial alignment; the label does not depend on narrative similarity. |

Across the 100 judgments, 50 are grade 0, 30 grade 1, and 20 grade 2; 50 are
relevant under binary metrics (`grade > 0`). Missing optional information and
unverified currency are not automatically labeled incompatible. Multiple
candidates may be relevant in each scenario.

## Compared methods

All three methods use the same requester/candidate direction, candidate
profiles, eligibility, and preassigned labels:

1. **Structured-only**: production sector (25), stage (20), financial (20),
   and geography (10) factors; semantic factor omitted.
2. **Semantic-only**: cosine similarity from the local Sentence Transformer
   representations of production-prepared profile text.
3. **Hybrid-v1**: the existing production formulas and weights: structured
   weights above plus semantic weight 25. No production weights or formulas
   were changed for this evaluation.

The hybrid candidate ordering uses the API's rounded ranking score,
compatibility score, evidence coverage, and candidate ID tie-break ordering.
It is the same business direction convention as the API: startup requester
compared to investor candidates, or investor requester compared to startup
candidates.

## Metric definitions

Metrics are calculated per scenario and then macro-averaged over the ten
scenarios (each scenario contributes equally).

- `Precision@K = relevant candidates in top min(K,N) / min(K,N)`.
- `Recall@K = relevant candidates in top K / all relevant candidates in the full scenario`.
- `DCG@K = sum((2^rel_i - 1) / log2(i + 1))` for 1-based rank `i`.
- `IDCG@K` uses the **complete scenario label set**, sorted by grade descending
  and truncated to K; `NDCG@K = DCG@K / IDCG@K` (zero if IDCG is zero).
- `MRR` is the reciprocal rank of the first grade-greater-than-zero result;
  it is zero when no relevant candidate is retrieved.

Precision denominators are K for these ten-candidate scenarios, and recall
denominators are five relevant profiles per scenario. The independently
calculated metric tests verify the NDCG denominator, precision/recall
denominators, relevant counts, and production hybrid tie-break behavior.

## Aggregate results

Values below are macro-averages; complete precision values are retained in the
results JSON and rounded here to three decimals.

| Method | P@1 | P@3 | P@5 | Recall@3 | Recall@5 | NDCG@3 | NDCG@5 | MRR |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Structured-only | 1.000 | 1.000 | 0.700 | 0.600 | 0.700 | 0.976 | 0.882 | 1.000 |
| Semantic-only | 0.500 | 0.567 | 0.520 | 0.340 | 0.520 | 0.381 | 0.419 | 0.675 |
| Hybrid-v1 | 1.000 | 0.900 | 0.760 | 0.540 | 0.760 | 0.725 | 0.801 | 1.000 |

Structured-only leads on P@3, Recall@3, and NDCG@3; hybrid leads on P@5,
Recall@5, and NDCG@5. Structured-only and hybrid tie on P@1 and MRR. These
results do not show universal hybrid superiority. The per-scenario result file
contains relevant counts and all three methods' candidate scores/rankings.

## Performance and related verification evidence

The recorded Stage 6 local performance checks are retained in
[SYSTEM_TEST_REPORT.md](../testing/SYSTEM_TEST_REPORT.md). They were small
development measurements, not load tests:

- Startup cold matching: one cold sample, 952.2 ms.
- Startup warm matching: 10-sample set, median 744.9 ms, min 626.1 ms, max
  808.3 ms; six eligible candidates.
- Investor warm matching: 10-sample set, median 724.8 ms, min 675.6 ms, max
  860.7 ms; six eligible candidates.
- Temporary isolated candidate-vector comparison: local inference median
  187.0 ms; persisted reuse median 96.4 ms (about 48% lower in this
  comparison). The saved summary does not preserve a separate sample count for
  this vector micro-measurement.

The recorded measurements support a local latency benefit from reusing
candidate vectors, but do not establish production throughput or predict
ranking quality. Admin dashboard latency and large-population performance
were not measured.

The authenticated API concurrency run used isolated synthetic accounts and a
uniquely named disposable PostgreSQL database. The reported opposite-direction
and duplicate request races returned one `201` and one `409`; acceptance versus
withdrawal produced one successful `200` and one state-conflict `409`;
repeated acceptance returned `409`; final state and notifications were
consistent. No live account records were used.

## Reproducibility caveats

Model files must already be locally available for offline reproduction. CPU,
model-library, and hardware versions affect elapsed time. The runner is an
evaluation tool and does not change runtime matching weights. V1 artifacts
remain unchanged for audit history; use v2 for the corrected methodology.
