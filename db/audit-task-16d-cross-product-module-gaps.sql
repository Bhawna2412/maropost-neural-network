-- Task 16D — Cross-product Article → Module gap audit (read-only)
-- Emits two result sets: article-level (raw) then cluster rollups.

WITH base AS (
  SELECT
    a.id AS article_id,
    coalesce(trim(a.title::text), '') AS article_title,
    a.product_id,
    a.branch_id,
    a.source_artifact_id,
    coalesce(nullif(trim(a.canonical_url::text), ''), nullif(trim(sa.source_url::text), ''), '') AS canonical_url,
    sa.ontology_path AS ontology_path,
    substring(sa.title::text FROM 1 FOR 400) AS sa_title_excerpt,
    substring(
      coalesce(
        (SELECT cx.content::text FROM artifact_chunks cx
         WHERE cx.artifact_id = a.source_artifact_id
         ORDER BY cx.chunk_index ASC NULLS LAST LIMIT 1),
        ''
      ) FROM 1 FOR 280
    ) AS snippet_short,
    CASE WHEN jsonb_typeof(sa.ontology_path) = 'array' THEN jsonb_array_length(sa.ontology_path) ELSE 0 END AS path_len
  FROM articles a
  INNER JOIN source_artifacts sa ON sa.id = a.source_artifact_id
  WHERE a.module_id IS NULL
),

chunk_blob AS (
  SELECT
    bx.source_artifact_id,
    string_agg(
      replace(replace(left(cx.content::text, 400), chr(10), ' '), chr(13), ' '),
      ' | ' ORDER BY cx.chunk_index
    ) AS top_chunks_text
  FROM base bx
  INNER JOIN LATERAL (
    SELECT c3.content, c3.chunk_index
    FROM artifact_chunks c3
    WHERE c3.artifact_id = bx.source_artifact_id
    ORDER BY c3.chunk_index ASC NULLS LAST
    LIMIT 3
  ) cx ON TRUE
  GROUP BY bx.source_artifact_id
),

blend AS (
  SELECT
    b.*,
    lower(
      concat_ws(
        chr(31),
        b.article_title,
        b.sa_title_excerpt,
        b.ontology_path::text,
        coalesce(cb.top_chunks_text, '')
      )
    ) AS evidence_blob
  FROM base b
  LEFT JOIN chunk_blob cb ON cb.source_artifact_id = b.source_artifact_id
),

branch_ord AS (
  SELECT
    bl.*,
    (
      SELECT ord.o::integer
      FROM jsonb_array_elements_text(bl.ontology_path) WITH ORDINALITY AS ord(seg, o)
      WHERE bl.branch_id IS NOT NULL AND ord.seg = bl.branch_id
      LIMIT 1
    ) AS branch_ord_exact
  FROM blend bl
),

token_offsets AS (
  SELECT
    bo.*,
    CASE
      WHEN bo.branch_ord_exact IS NOT NULL THEN bo.branch_ord_exact + 1
      WHEN bo.branch_ord_exact IS NULL AND bo.path_len >= 4 THEN 4
      ELSE NULL::integer END AS primary_ord,
    CASE
      WHEN bo.branch_ord_exact IS NOT NULL THEN bo.branch_ord_exact + 2
      WHEN bo.branch_ord_exact IS NULL AND bo.path_len >= 5 THEN 5
      ELSE NULL::integer END AS secondary_ord,
    CASE WHEN bo.branch_ord_exact IS NULL THEN 'positional_heuristic' ELSE 'branch_token_matched' END AS ontology_branch_mode
  FROM branch_ord bo
),

tok AS (
  SELECT
    t.*,
    (SELECT z.seg::text FROM jsonb_array_elements_text(t.ontology_path) WITH ORDINALITY AS z(seg, o) WHERE o = t.branch_ord_exact LIMIT 1)::text AS branch_segment_resolved,
    (SELECT z.seg::text FROM jsonb_array_elements_text(t.ontology_path) WITH ORDINALITY AS z(seg, o) WHERE o = t.primary_ord LIMIT 1)::text AS ontology_primary_after_branch,
    (SELECT z.seg::text FROM jsonb_array_elements_text(t.ontology_path) WITH ORDINALITY AS z(seg, o) WHERE o = t.secondary_ord LIMIT 1)::text AS ontology_secondary_segment
  FROM token_offsets t
),

flags AS (
  SELECT
    tk.*,
    tk.evidence_blob ~* '(marketing|promotions?|campaigns?|\bseo\b|reviews?\b|\bratings?\b|conversion|social\s+proof|moderation\b|ravecapture|\bugc\b|visual\s+content)' AS flag_marketing,
    tk.evidence_blob ~* '(integrations?\b|\badd-on\b|add-ons\b|addons?\b|embedding|embedded\b|oauth\b|\bconnector\b|\bplug-?ins\b|third[- ]party)' AS flag_integration,
    tk.evidence_blob ~* '(reportings?\b|\breports?\b|\bforecast\w*|analytics|insights\b|dashboards?\b)' AS flag_reporting,
    tk.evidence_blob ~* '(shippings?\b|freights?|\bcarriers?\b|parcels?\b|dispatches?\b|\bfulfil\w+|fullfil\w+|labels?\b)' AS flag_shipping,
    tk.evidence_blob ~* '(\binventor(y|ies)\b|\bskus?\b|\bwarehouse\b|\bvariants?\b|pick.?pack|\bstock\b)' AS flag_inventory,
    tk.evidence_blob ~* '(automations?\b|workflows?\b|automates?)' AS flag_automation
  FROM tok tk
),

slugged AS (
  SELECT
    f.*,
    CASE
      WHEN f.ontology_primary_after_branch IS NOT NULL AND trim(lower(f.ontology_primary_after_branch::text)) ~ '^add-ons?$'
           AND f.ontology_secondary_segment IS NOT NULL AND trim(lower(f.ontology_secondary_segment::text)) ~ '^marketing'
             THEN 'marketing-add-ons'::text

      WHEN f.ontology_primary_after_branch IS NOT NULL AND f.ontology_primary_after_branch ILIKE '%add-on%'
           AND f.ontology_secondary_segment IS NOT NULL AND f.ontology_secondary_segment ILIKE '%marketing%'
             THEN 'marketing-add-ons'::text

      WHEN f.flag_marketing AND f.evidence_blob ~* '(reviews?\b|ravecapture|moderations?\b|\brating\b|\bugc\b|photos?\b)' THEN 'reviews-and-ugc'::text
      WHEN f.flag_marketing AND f.flag_integration THEN 'marketing-add-ons'::text
      WHEN f.flag_marketing AND (f.ontology_secondary_segment ILIKE '%marketing%' OR f.ontology_primary_after_branch ILIKE '%marketing%') THEN 'marketing-add-ons'::text
      WHEN f.flag_marketing THEN 'marketing-capabilities'::text

      WHEN f.flag_reporting THEN 'reporting'::text
      WHEN f.evidence_blob ~* '\banalytics\b' THEN 'analytics'::text
      WHEN f.flag_integration THEN 'integrations'::text
      WHEN f.flag_automation THEN 'automation'::text
      WHEN f.flag_shipping THEN 'shipping'::text
      WHEN f.flag_inventory THEN 'inventory'::text

      WHEN f.ontology_primary_after_branch IS NOT NULL THEN
        regexp_replace(
          lower(trim(regexp_replace(f.ontology_primary_after_branch::text, '[^[:alnum:]]+', '-', 'g'))),
          '-{2,}', '-', 'g'
        )
      ELSE 'unclassified-gap'::text
    END AS derived_candidate_module_name

  FROM flags f
),

clustered_fields AS (
  SELECT
    s.*,

    concat_ws('|',
      coalesce(s.product_id::text, '_noprod'),
      coalesce(nullif(lower(trim(s.ontology_primary_after_branch::text)), ''), '_nopri'),
      coalesce(nullif(lower(trim(s.ontology_secondary_segment::text)), ''), '_nosec'),
      regexp_replace(lower(trim(s.derived_candidate_module_name::text)), '[^a-z0-9]+', '_', 'g')
    ) AS cluster_key,

    concat_ws(
      ' ',
      '(' || coalesce(s.product_id::text, 'unknown-product') || ')',
      coalesce(nullif(trim(s.ontology_primary_after_branch::text), ''), '∅-primary'),
      CASE WHEN s.ontology_secondary_segment IS NOT NULL THEN '› ' || trim(s.ontology_secondary_segment::text) END
    )::text AS cluster_name,

    (
      s.derived_candidate_module_name = 'marketing-add-ons'
      OR (
        s.ontology_primary_after_branch IS NOT NULL AND s.ontology_primary_after_branch ILIKE '%add-on%'
        AND s.ontology_secondary_segment IS NOT NULL AND s.ontology_secondary_segment ILIKE '%marketing%'
      )
    ) AS matches_marketing_add_on_pattern,

    CASE
      WHEN s.ontology_branch_mode = 'branch_token_matched' AND s.ontology_primary_after_branch IS NOT NULL THEN 'medium'::text
      WHEN s.ontology_primary_after_branch IS NOT NULL THEN 'medium'::text
      ELSE 'low'::text
    END AS row_signal_strength

  FROM slugged s
)

SELECT
  'raw'::text AS result_set,
  cluster_key::text,
  cluster_name::text,
  matches_marketing_add_on_pattern AS row_matches_marketing_add_on_pattern,
  ontology_branch_mode::text,
  row_signal_strength::text AS row_confidence_hint,

  article_id::text,
  article_title::text AS title,
  product_id::text,
  branch_id::text,
  source_artifact_id::text,
  canonical_url::text,
  ontology_path,
  snippet_short::text AS content_snippet_short,

  branch_ord_exact,
  branch_segment_resolved::text,
  ontology_primary_after_branch::text,
  ontology_secondary_segment::text,

  flag_marketing,
  flag_integration,
  flag_reporting,
  flag_shipping,
  flag_inventory,
  flag_automation,

  derived_candidate_module_name::text AS proposed_candidate_module_name,

  concat_ws('|',
    CASE WHEN flag_marketing THEN 'mk' END,
    CASE WHEN flag_integration THEN 'int' END,
    CASE WHEN flag_reporting THEN 'rep' END,
    CASE WHEN flag_shipping THEN 'shp' END,
    CASE WHEN flag_inventory THEN 'inv' END,
    CASE WHEN flag_automation THEN 'aut' END
  )::text AS keyword_flag_codes

FROM clustered_fields
ORDER BY product_id ASC NULLS LAST, cluster_key, article_id;


WITH base AS (
  SELECT
    a.id AS article_id,
    coalesce(trim(a.title::text), '') AS article_title,
    a.product_id,
    a.branch_id,
    a.source_artifact_id,
    coalesce(nullif(trim(a.canonical_url::text), ''), nullif(trim(sa.source_url::text), ''), '') AS canonical_url,
    sa.ontology_path AS ontology_path,
    substring(sa.title::text FROM 1 FOR 400) AS sa_title_excerpt,
    substring(coalesce((SELECT cx.content::text FROM artifact_chunks cx WHERE cx.artifact_id = a.source_artifact_id ORDER BY cx.chunk_index ASC NULLS LAST LIMIT 1), '') FROM 1 FOR 280) AS snippet_short,
    CASE WHEN jsonb_typeof(sa.ontology_path) = 'array' THEN jsonb_array_length(sa.ontology_path) ELSE 0 END AS path_len
  FROM articles a
  INNER JOIN source_artifacts sa ON sa.id = a.source_artifact_id
  WHERE a.module_id IS NULL
),

chunk_blob AS (
  SELECT bx.source_artifact_id,
    string_agg(replace(replace(left(cx.content::text, 400), chr(10), ' '), chr(13), ' '), ' | ' ORDER BY cx.chunk_index) AS top_chunks_text
  FROM base bx
  INNER JOIN LATERAL (
    SELECT c3.content, c3.chunk_index FROM artifact_chunks c3 WHERE c3.artifact_id = bx.source_artifact_id ORDER BY c3.chunk_index ASC NULLS LAST LIMIT 3
  ) cx ON TRUE
  GROUP BY bx.source_artifact_id
),

blend AS (
  SELECT b.*, lower(concat_ws(chr(31), b.article_title, b.sa_title_excerpt, b.ontology_path::text, coalesce(cb.top_chunks_text, ''))) AS evidence_blob
  FROM base b LEFT JOIN chunk_blob cb ON cb.source_artifact_id = b.source_artifact_id
),

branch_ord AS (
  SELECT bl.*, (SELECT ord.o::integer FROM jsonb_array_elements_text(bl.ontology_path) WITH ORDINALITY AS ord(seg, o) WHERE bl.branch_id IS NOT NULL AND ord.seg = bl.branch_id LIMIT 1) AS branch_ord_exact
  FROM blend bl
),

token_offsets AS (
  SELECT bo.*,
    CASE WHEN bo.branch_ord_exact IS NOT NULL THEN bo.branch_ord_exact + 1 WHEN bo.branch_ord_exact IS NULL AND bo.path_len >= 4 THEN 4 END AS primary_ord,
    CASE WHEN bo.branch_ord_exact IS NOT NULL THEN bo.branch_ord_exact + 2 WHEN bo.branch_ord_exact IS NULL AND bo.path_len >= 5 THEN 5 END AS secondary_ord,
    CASE WHEN bo.branch_ord_exact IS NULL THEN 'positional_heuristic' ELSE 'branch_token_matched' END AS ontology_branch_mode
  FROM branch_ord bo
),

tok AS (
  SELECT t.*,
    (SELECT z.seg::text FROM jsonb_array_elements_text(t.ontology_path) WITH ORDINALITY AS z(seg, o) WHERE o = t.branch_ord_exact LIMIT 1)::text AS branch_segment_resolved,
    (SELECT z.seg::text FROM jsonb_array_elements_text(t.ontology_path) WITH ORDINALITY AS z(seg, o) WHERE o = t.primary_ord LIMIT 1)::text AS ontology_primary_after_branch,
    (SELECT z.seg::text FROM jsonb_array_elements_text(t.ontology_path) WITH ORDINALITY AS z(seg, o) WHERE o = t.secondary_ord LIMIT 1)::text AS ontology_secondary_segment
  FROM token_offsets t
),

flags AS (
  SELECT tk.*,
    tk.evidence_blob ~* '(marketing|promotions?|campaigns?|\bseo\b|reviews?\b|\bratings?\b|conversion|social\s+proof|moderation\b|ravecapture|\bugc\b|visual\s+content)' AS flag_marketing,
    tk.evidence_blob ~* '(integrations?\b|\badd-on\b|add-ons\b|addons?\b|embedding|embedded\b|oauth\b|\bconnector\b|\bplug-?ins\b|third[- ]party)' AS flag_integration,
    tk.evidence_blob ~* '(reportings?\b|\breports?\b|\bforecast\w*|analytics|insights\b|dashboards?\b)' AS flag_reporting,
    tk.evidence_blob ~* '(shippings?\b|freights?|\bcarriers?\b|parcels?\b|dispatches?\b|\bfulfil\w+|fullfil\w+|labels?\b)' AS flag_shipping,
    tk.evidence_blob ~* '(\binventor(y|ies)\b|\bskus?\b|\bwarehouse\b|\bvariants?\b|pick.?pack|\bstock\b)' AS flag_inventory,
    tk.evidence_blob ~* '(automations?\b|workflows?\b|automates?)' AS flag_automation
  FROM tok tk
),

slugged AS (
  SELECT f.*,

    CASE
      WHEN f.ontology_primary_after_branch IS NOT NULL AND trim(lower(f.ontology_primary_after_branch::text)) ~ '^add-ons?$'
           AND f.ontology_secondary_segment IS NOT NULL AND trim(lower(f.ontology_secondary_segment::text)) ~ '^marketing'
             THEN 'marketing-add-ons'::text
      WHEN f.ontology_primary_after_branch IS NOT NULL AND f.ontology_primary_after_branch ILIKE '%add-on%'
           AND f.ontology_secondary_segment IS NOT NULL AND f.ontology_secondary_segment ILIKE '%marketing%'
             THEN 'marketing-add-ons'::text
      WHEN f.flag_marketing AND f.evidence_blob ~* '(reviews?\b|ravecapture|moderations?\b|\brating\b|\bugc\b|photos?\b)' THEN 'reviews-and-ugc'::text
      WHEN f.flag_marketing AND f.flag_integration THEN 'marketing-add-ons'::text
      WHEN f.flag_marketing AND (f.ontology_secondary_segment ILIKE '%marketing%' OR f.ontology_primary_after_branch ILIKE '%marketing%') THEN 'marketing-add-ons'::text
      WHEN f.flag_marketing THEN 'marketing-capabilities'::text
      WHEN f.flag_reporting THEN 'reporting'::text
      WHEN f.evidence_blob ~* '\banalytics\b' THEN 'analytics'::text
      WHEN f.flag_integration THEN 'integrations'::text
      WHEN f.flag_automation THEN 'automation'::text
      WHEN f.flag_shipping THEN 'shipping'::text
      WHEN f.flag_inventory THEN 'inventory'::text
      WHEN f.ontology_primary_after_branch IS NOT NULL THEN regexp_replace(lower(trim(regexp_replace(f.ontology_primary_after_branch::text, '[^[:alnum:]]+', '-', 'g'))), '-{2,}', '-', 'g')
      ELSE 'unclassified-gap'::text
    END AS derived_candidate_module_name

  FROM flags f
),

clustered_fields AS (
  SELECT s.*,

    concat_ws('|',
      coalesce(s.product_id::text, '_noprod'),
      coalesce(nullif(lower(trim(s.ontology_primary_after_branch::text)), ''), '_nopri'),
      coalesce(nullif(lower(trim(s.ontology_secondary_segment::text)), ''), '_nosec'),
      regexp_replace(lower(trim(s.derived_candidate_module_name::text)), '[^a-z0-9]+', '_', 'g')
    ) AS cluster_key,

    concat_ws(
      ' ',
      '(' || coalesce(s.product_id::text, 'unknown-product') || ')',
      coalesce(nullif(trim(s.ontology_primary_after_branch::text), ''), '∅-primary'),
      CASE WHEN s.ontology_secondary_segment IS NOT NULL THEN '› ' || trim(s.ontology_secondary_segment::text) END
    )::text AS cluster_name,

    (
      s.derived_candidate_module_name = 'marketing-add-ons'
      OR (
        s.ontology_primary_after_branch IS NOT NULL AND s.ontology_primary_after_branch ILIKE '%add-on%'
        AND s.ontology_secondary_segment IS NOT NULL AND s.ontology_secondary_segment ILIKE '%marketing%'
      )
    ) AS matches_marketing_add_on_pattern

  FROM slugged s
),

rollup AS (
  SELECT
    cf.cluster_key,
    cf.cluster_name,
    cf.product_id,

    COUNT(*)::bigint AS article_count,

    (
      SELECT array_agg(xid ORDER BY xid)
      FROM (
        SELECT cf2.article_id::text AS xid FROM clustered_fields cf2
        WHERE cf2.cluster_key = cf.cluster_key ORDER BY cf2.article_id FETCH FIRST 5 ROW ONLY
      ) s
    ) AS sample_article_ids,

    (
      ARRAY(
        SELECT coalesce(trim(t2.article_title::text), '(untitled)')
        FROM clustered_fields t2
        WHERE t2.cluster_key = cf.cluster_key
        ORDER BY t2.article_id::text
        FETCH FIRST 5 ROW ONLY
      )
    ) AS sample_titles,

    CASE WHEN MIN(cf.derived_candidate_module_name::text) = MAX(cf.derived_candidate_module_name::text)
         THEN MIN(cf.derived_candidate_module_name::text) ELSE 'mixed-review-required'::text END AS rollup_candidate_module_name,

    CASE
      WHEN COUNT(*) >= 2
           AND COUNT(DISTINCT concat_ws('|', cf.ontology_primary_after_branch::text, cf.ontology_secondary_segment::text)) = 1
           AND MAX(cf.ontology_primary_after_branch) IS NOT NULL
        THEN 'high'::text

      WHEN COUNT(*) >= 2 AND COUNT(DISTINCT cf.derived_candidate_module_name::text) = 1
        THEN 'medium'::text

      WHEN COUNT(*) >= 2
        THEN 'medium'::text

      WHEN COUNT(*) = 1 AND MAX(cf.ontology_primary_after_branch) IS NOT NULL
        THEN 'medium'::text

      ELSE 'low'::text
    END AS cluster_confidence,

    bool_or(matches_marketing_add_on_pattern) AS cluster_has_marketing_add_on_pattern,

    SUM(CASE WHEN matches_marketing_add_on_pattern THEN 1 ELSE 0 END)::bigint AS marketing_add_on_rows_in_cluster

  FROM clustered_fields cf
  GROUP BY cf.cluster_key, cf.cluster_name, cf.product_id
)

SELECT
  'clusters'::text AS result_set,
  cluster_key::text,
  cluster_name::text,
  product_id::text,
  article_count,
  sample_article_ids,
  sample_titles,
  rollup_candidate_module_name AS proposed_candidate_module_name,
  cluster_confidence,

  CASE
    WHEN article_count >= 3 AND rollup_candidate_module_name <> 'mixed-review-required' THEN 'taxonomy_batch_candidate'::text
    WHEN article_count = 1 AND cluster_confidence = 'low'::text THEN 'singleton_low_signal'::text
    ELSE 'review_cluster'::text
  END AS cluster_note,

  cluster_has_marketing_add_on_pattern,
  marketing_add_on_rows_in_cluster

FROM rollup
ORDER BY article_count DESC, product_id ASC NULLS LAST, cluster_key;
