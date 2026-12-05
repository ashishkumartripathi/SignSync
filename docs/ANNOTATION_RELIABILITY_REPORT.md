# SignSync — Annotation Reliability & Agreement Report (`Track 4.1`)

**Implementation:** [`backend/app/dataset/annotations.py`](../backend/app/dataset/annotations.py) (`AnnotationLedger.compute_inter_annotator_agreement`), tested in [`backend/tests/test_track4_1_assurance.py`](../backend/tests/test_track4_1_assurance.py).

---

## 1. Agreement Metrics & Honest Eligibility Rules

SignSync computes **pairwise Cohen's kappa** and **multi-rater Fleiss' kappa** exclusively over independent pre-adjudication `truth_source == "human_annotator"` ratings:
- **`adjudicator` records excluded from agreement:** Post-hoc tie-breaking after viewing conflicting human labels is resolution, not independent rater agreement.
- **`synthetic_generator` excluded:** Programmatic labels carry zero human perceptual judgment and must not produce human reliability figures.

### Degenerate & Insufficient-Data Refusal
Scores are **never fabricated** (`None` returned cleanly with explicit `status` reason):
1. `< 2` independent human ratings -> `insufficient_human_ratings`.
2. `< 2` shared items between any annotator pair -> `insufficient_shared_samples` (`sufficient_sample_size=false` reported whenever shared overlap `< 5`).
3. Degenerate zero marginal variance (e.g., all raters label every item `"open_palm"`, yielding $p_e = 1.0$) -> `cohens_kappa = null`, `status = "undefined_degenerate_marginal"` rather than reporting misleading `1.0` or `0.0`.
4. Unequal number of independent human raters across items -> `fleiss_kappa = null`, `fleiss_kappa_status = "unequal_rater_counts_across_samples"`.

---

## 2. Adversarial Annotation Guarantees Verified

- **Strict Vocabulary Membership:** Out-of-vocabulary guesses like `"not_a_real_sign"` fail `400 invalid_annotation_label`.
- **Reviewer Accountability:** Empty, newline-containing, or reserved Windows device IDs (`""`, `"CON"`, `"rev\n"`) fail `400 invalid_identifier`.
- **Append-Only Revision History:** Multiple revisions increment `annotation_version` (`1, 2, 3...`) without mutating earlier judgments.
- **Disagreement & Adjudication:** Conflicting human labels transition the sample to `status="disputed"` (`resolved_label=null`), automatically excluding it from published training splits until a senior `adjudicator` appends a resolution.
- **Model-as-Truth Prevention:** `truth_source="model_prediction"` is rejected cleanly with `400 invalid_truth_source`.
- **Deletion Propagation:** Deleting a subject or sample deletes associated annotation rows in `annotations/<dataset_id>_annotations.jsonl`.

---

## 3. Current Empirical Status on Repository Data

- Human multi-rater overlap currently measured on committed corpus: **None (`0` human participant samples stored in Git)**.
- Verification on balanced test fixtures in `test_inter_annotator_agreement_cohens_and_fleiss_kappa_honesty` matched hand-derived $\kappa = 0.8000$ (Cohen's) and Fleiss' $\kappa \approx 0.798$ within $10^{-3}$.
