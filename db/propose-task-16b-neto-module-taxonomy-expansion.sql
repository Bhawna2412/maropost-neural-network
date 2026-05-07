-- Task 16B — Read-only proposal: Neto module taxonomy expansion + governed fallback rules
-- Evidence case: RaveCapture article (Tasks 1.6 / 1.6A). Does NOT INSERT/UPDATE any table.

-- ── 1. Current unmapped article and taxonomy-gap rationale ─────────────────────
SELECT
  '1_current_gap_case'::text AS report_block,
  'article_connector-galaxy-help-article-b7010598126b9f440993871c'::text AS article_id,
  'RaveCapture'::text AS title,
  'neto-by-maropost'::text AS product_id,
  'help-articles'::text AS branch_id,
  '["Maropost", "Neto by Maropost", "help-articles", "Add-ons", "Marketing", "RaveCapture"]'::text AS ontology_path_json,
  'https://galaxy.maropost.com/kb/articles/3-ravecapture'::text AS source_url_canonical_url,
  coalesce(
    (
      SELECT string_agg(pm.id::text, ', ' ORDER BY pm.module_key::text)
      FROM product_modules pm
      WHERE pm.product_id = 'neto-by-maropost'
    ),
    '(no modules in DB)'
  ) AS existing_candidate_product_module_ids,

  $$Current Neto shells (inventory, sales-channels, shipping) describe operations, storefront channels, and fulfilment—not Add-ons › Marketing › reviews / UGC / third-party marketing integrations. ontology_path explicitly nests under Add-ons → Marketing while ontology_spine.module remains null; stuffing this article into inventory, shipping, or sales-channels would misrepresent taxonomy and break governed confidence (Task 1.6). Treat as module_gap, not "nearest neighbour".$$::text
    AS why_current_candidates_are_insufficient;

-- ── 2. Proposed module candidate(s); Option A promoted, Option D alternate ─────────
WITH proposed AS (
  SELECT *
  FROM (
    VALUES
      (
        'marketing-add-ons'::text,
        'neto-by-maropost-marketing-add-ons'::text,
        'Marketing add-ons'::text,
        $$Third-party marketing, reviews, ratings, visual UGC, and related storefront marketing integrations under the Neto Galaxy help breadcrumb Add-ons › Marketing—including future articles that are product-scoped integrations rather than fulfilment or channel configuration.$$::text,
        $$Task 16A ontology_path + ontology_spine folder path; KB URL slug 3-ravecapture; corpus themes: reviews moderation SEO UGC.$$::text,
        'medium'::text,
        $$Broadest reusable shell under Galaxy folder "Marketing" without vendor-specific slug; accommodates RaveCapture class content and analogous add-ons.$$::text,
        'recommended_primary'::text,
        'Option A: marketing-add-ons'::text,
        $$Covers ontology folder Add-ons › Marketing broadly; preferable to vendor-specific modules; narrower than unmanaged "integrations"; avoids implying marketplace commerce.$$::text
      ),
      (
        'reviews-and-ugc'::text,
        'neto-by-maropost-reviews-and-ugc'::text,
        'Reviews and UGC'::text,
        $$Verified customer reviews, photos, moderation workflows, syndication/visual marketing tied to ratings and authenticity programs for Neto merchants.$$::text,
        $$Derived from Task 16A chunk focus on reviews moderation AI responder visual marketing.$$::text,
        'medium'::text,
        $$Use if governance insists on signalling trust/reputation domain explicitly; narrower than Marketing add-ons.$$::text,
        'alternate_if_governance_prioritizes_signals_domain'::text,
        'Option D: reviews-ugc'::text,
        $$Keeps taxonomy sharp for reputation programs but may multiply modules if many marketing add-ons are not strictly reviews.$$::text
      )
    ) AS t (
      proposed_module_key,
      proposed_product_modules_id,
      proposed_label,
      proposed_description,
      evidence_source,
      confidence,
      recommendation_reason,
      proposal_role,
      source_option_bucket,
      option_notes_for_governance
    )
)
SELECT
  '2_proposed_module_rows'::text AS report_block,
  proposed_module_key,
  proposed_product_modules_id,
  proposed_label,
  proposed_description,
  evidence_source,
  confidence,
  recommendation_reason,
  proposal_role,
  source_option_bucket,
  option_notes_for_governance
FROM proposed;

-- ── 3. Classification status ────────────────────────────────────────────────────
SELECT
  '3_suggested_classification_status'::text AS report_block,
  'module_gap'::text AS primary_status,
  'pending_taxonomy_review'::text AS workflow_status,
  $$Evidence-driven gap: ontology_path cannot be routed to seeded Neto inventory | shipping | sales-channel modules.$$
    AS rationale;

-- ── 4. Governance rule bundle + option decision ───────────────────────────────
SELECT
  '4_governance_and_option_pick'::text AS report_block,

  $$Article → Module mapping should only proceed when ONE of:

  (1) source_artifacts.module_id references an existing product_modules.id for the SAME product AND (when branch_id present) product_branch_modules authorizes branch ↔ module linkage;

  OR (2) Exactly ONE branch-valid product_modules candidate exists for that article.product_id + resolved branch via product_branch_modules;

  OR (3) Approved taxonomy expansion added product_modules (+ optional product_branch_modules links) documented in governance and verified by db/verify-task-14-product-modules-seeding.sql / successors.

Otherwise:
  • keep articles.module_id NULL;
  • emit module_gap (and pending_taxonomy_review) signals for dashboards;
  • hold article/module assignment until curator or automated policy approves expanded taxonomy.$$
    AS suggested_governance_mapping_rule_plaintext,

  'Option A: marketing-add-ons'::text AS recommended_option_label,

  $$
Option B integrations — REJECT primary: excessively broad unless Neto adopts a deliberate "integrations" spine; overlaps engineering concerns and hides marketing-vs-ops distinctions.

Option C marketplace-add-ons — REJECT: ontology is Marketing add-ons, not marketplace listings or channel onboarding.

Option D reviews-ugc — ACCEPT alternate: sharper when governance wants visibility into reputation tooling; defer if future Add-ons › Marketing spans beyond reviews.$$::text
    AS rejected_options_and_why_plaintext,

  true::boolean AS taxonomy_expansion_is_recommended,
  $$Approve at least Option A primary (marketing-add-ons) alongside product_branch_modules rows for branches that expose marketing integrations (starting with help-articles × new module PK).$$::text
    AS taxonomy_expansion_followup_note;
