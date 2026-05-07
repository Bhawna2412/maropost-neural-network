-- Task 16A — Read-only inspection for RaveCapture manual module classification
-- Article / artifact fixed to Task 1.6 findings (adjust constants if cloning for other rows).
--
-- Does not UPDATE articles, source_artifacts, artifact_chunks, or any other table.

WITH target_article_id AS (
  SELECT 'article_connector-galaxy-help-article-b7010598126b9f440993871c'::text AS article_id,
         'connector-galaxy-help-article-b7010598126b9f440993871c'::text AS source_artifact_id
),

base AS (
  SELECT a.id AS article_id,
         a.title AS article_title,
         a.slug AS article_slug,
         a.canonical_url,
         a.product_id AS product_id,
         a.branch_id AS branch_id,
         a.source_artifact_id,
         a.source_family AS article_source_family,
         sa.connector_id AS sa_connector_id,
         sa.source_family AS sa_source_family,
         sa.title AS sa_title,
         sa.source_url AS sa_source_url,
         sa.module_id AS sa_module_id,
         sa.branch_id AS sa_branch_id,
         sa.mapping_status AS sa_mapping_status,
         sa.mapping_scope AS sa_mapping_scope,
         sa.mapping_confidence AS sa_mapping_confidence,
         sa.mapping_rationale AS sa_mapping_rationale,
         sa.ontology_path AS sa_ontology_path,
         sa.ontology_spine::text AS sa_ontology_spine_text,
         sa.artifact_type,
         substring(sa.raw::text from 1 for 1200) AS sa_raw_excerpt_text
  FROM articles a
  JOIN target_article_id t ON a.id = t.article_id
  JOIN source_artifacts sa ON sa.id = a.source_artifact_id
),

chunks_no_alias AS (
  SELECT string_agg(
           format('[chunk #%s title=%s] %s ...', c.chunk_index::text,
             COALESCE(left(c.title, 80), ''), substring(COALESCE(c.content, '') from 1 for 400)),
           E'\n' ORDER BY c.chunk_index)
  FROM artifact_chunks c
  WHERE c.artifact_id = (SELECT source_artifact_id FROM target_article_id)
),

candidates AS (
  SELECT
    string_agg(pm.id::text, ', ' ORDER BY pm.module_key) AS all_neto_modules
  FROM product_modules pm
  WHERE pm.product_id = 'neto-by-maropost'
),

branch_valid AS (
  SELECT string_agg(distinct pbm.module_id::text, ', ' ORDER BY pbm.module_id::text) AS help_articles_modules
  FROM product_branch_modules pbm
  JOIN product_branches pb ON pb.id = pbm.branch_id
  WHERE pb.product_id = 'neto-by-maropost'
    AND (pb.branch_key = 'help-articles' OR pb.id LIKE '%-help-articles')
),

evidence AS (
  SELECT b.*,
         COALESCE((SELECT * FROM chunks_no_alias), '(no chunks)') AS chunk_snippets,
         c.all_neto_modules,
         bv.help_articles_modules,
         lower(b.sa_ontology_path::text || ' ' || coalesce(b.article_title, '') || ' ' || coalesce(b.sa_title, '') || ' '
           || coalesce(b.canonical_url, '') || ' ' || coalesce(b.sa_source_url, '') || ' '
           || coalesce((SELECT * FROM chunks_no_alias), '')) AS evidence_blob
  FROM base b
  CROSS JOIN candidates c
  CROSS JOIN branch_valid bv
),

scored AS (
  SELECT e.*,
         (e.evidence_blob ~* '(^|[^a-z])inventory([^a-z]|$)|\bstock\b|warehouse|pick.?pack|sku\b') AS hit_inventory,
         (e.evidence_blob ~* 'shipping|freight|carrier|label|fulfil|fulfill|dispatch|parcel') AS hit_shipping,
         (e.evidence_blob ~* 'sales channel|marketplace|channel config|multichannel|ebay|amazon shopify|storefront config') AS hit_sales_channels,
         (e.sa_ontology_path::text ~* 'inventory|stock|warehouse|sku') AS path_inventory,
         (e.sa_ontology_path::text ~* 'shipping|fulfil|fulfill|carrier|dispatch') AS path_shipping,
         (e.sa_ontology_path::text ~* 'sales channel|marketplace|channel|multichannel') AS path_sales_channels,
         (e.sa_ontology_path::text ~* 'marketing|add-on|addon|review|ravecapture|ugc') AS path_marketing_addon
  FROM evidence e
),

rec AS (
  SELECT s.*,
         CASE
           WHEN s.sa_module_id IS NOT NULL
             AND EXISTS (SELECT 1 FROM product_modules pm WHERE pm.id = s.sa_module_id AND pm.product_id = s.product_id)
             AND NOT EXISTS (
               SELECT 1 FROM product_branch_modules pbm
               JOIN product_branches pb ON pb.id = pbm.branch_id AND pb.product_id = s.product_id
               WHERE pbm.module_id = s.sa_module_id
                 AND (pb.branch_key = s.branch_id OR pb.id = s.branch_id)
             )
             THEN NULL::text
           WHEN s.sa_module_id IS NOT NULL
             AND EXISTS (
               SELECT 1 FROM product_modules pm
               JOIN product_branch_modules pbm ON pbm.module_id = pm.id
               JOIN product_branches pb ON pb.id = pbm.branch_id AND pb.product_id = s.product_id
               WHERE pm.id = s.sa_module_id
                 AND (pb.branch_key = s.branch_id OR pb.id = s.branch_id)
             )
             THEN s.sa_module_id::text
           WHEN s.path_inventory AND NOT s.path_shipping AND NOT s.path_sales_channels
                AND s.hit_inventory AND NOT s.hit_shipping AND NOT s.hit_sales_channels
             THEN 'neto-by-maropost-inventory'::text
           WHEN s.path_shipping AND NOT s.path_inventory AND NOT s.path_sales_channels
                AND s.hit_shipping AND NOT s.hit_inventory AND NOT s.hit_sales_channels
             THEN 'neto-by-maropost-shipping'::text
           WHEN s.path_sales_channels AND NOT s.path_inventory AND NOT s.path_shipping
                AND s.hit_sales_channels AND NOT s.hit_inventory AND NOT s.hit_shipping
             THEN 'neto-by-maropost-sales-channels'::text
           ELSE NULL::text
         END AS recommended_module_id_raw,
         CASE
           WHEN s.sa_module_id IS NOT NULL
             AND EXISTS (
               SELECT 1 FROM product_modules pm
               JOIN product_branch_modules pbm ON pbm.module_id = pm.id
               JOIN product_branches pb ON pb.id = pbm.branch_id AND pb.product_id = s.product_id
               WHERE pm.id = s.sa_module_id
                 AND (pb.branch_key = s.branch_id OR pb.id = s.branch_id)
             )
             THEN 'high'::text
           WHEN s.path_inventory AND NOT s.path_shipping AND NOT s.path_sales_channels
                AND s.hit_inventory AND NOT s.hit_shipping AND NOT s.hit_sales_channels
             THEN 'high'::text
           WHEN s.path_shipping AND NOT s.path_inventory AND NOT s.path_sales_channels
                AND s.hit_shipping AND NOT s.hit_inventory AND NOT s.hit_sales_channels
             THEN 'high'::text
           WHEN s.path_sales_channels AND NOT s.path_inventory AND NOT s.path_shipping
                AND s.hit_sales_channels AND NOT s.hit_inventory AND NOT s.hit_shipping
             THEN 'high'::text
           WHEN s.path_marketing_addon AND NOT s.path_inventory AND NOT s.path_shipping AND NOT s.path_sales_channels
             THEN 'low'::text
           ELSE 'low'::text
         END AS confidence_raw
  FROM scored s
)

SELECT
  r.article_id::text AS article_id,
  r.article_title::text AS title,
  r.article_slug::text AS article_slug,
  r.canonical_url::text AS canonical_url,
  r.product_id::text AS product_id,
  r.branch_id::text AS branch_id,
  r.source_artifact_id::text AS source_artifact_id,

  r.sa_title::text AS source_artifact_title,
  r.sa_source_url::text AS source_artifact_url,
  r.sa_ontology_path::text AS source_artifact_category_path_json,
  r.sa_module_id::text AS source_artifact_module_id,
  r.sa_branch_id::text AS source_artifact_branch_id,
  r.sa_mapping_status::text AS source_artifact_mapping_status,
  r.sa_mapping_scope::text AS source_artifact_mapping_scope,
  r.sa_mapping_confidence::text AS source_artifact_mapping_confidence,
  r.sa_mapping_rationale::text AS source_artifact_mapping_rationale,
  r.sa_ontology_spine_text AS source_artifact_ontology_spine_excerpt,
  r.sa_raw_excerpt_text AS source_artifact_raw_json_excerpt,

  r.chunk_snippets AS related_chunk_text_snippets,

  r.all_neto_modules AS candidate_modules_neto_all,
  r.help_articles_modules AS candidate_modules_branch_valid_help_articles,

  CASE
    WHEN r.recommended_module_id_raw IS NOT NULL AND r.confidence_raw = 'high' THEN r.recommended_module_id_raw
    ELSE NULL::text
  END AS recommended_module_id,

  CASE
    WHEN r.recommended_module_id_raw IS NOT NULL AND r.confidence_raw = 'high' THEN
      'Explicit alignment: validated source_artifact.module_id with branch-module link, OR ontology_path + supporting text uniquely match one seeded module key (inventory / shipping / sales-channels).'
    WHEN r.path_marketing_addon AND r.recommended_module_id_raw IS NULL THEN
      'Ontology places the article under Add-ons > Marketing (RaveCapture reviews/UGC). None of the three seeded Neto modules (inventory, shipping, sales-channels) are named in that path; body text is marketing/reviews, not inventory or shipping. Do not auto-assign from metadata — extend product module taxonomy or curate manually.'
    ELSE
      'Insufficient explicit signal to map to exactly one of inventory / shipping / sales-channels; review ontology_path, URL, and snippets manually.'
  END AS recommendation_reason,

  CASE
    WHEN r.recommended_module_id_raw IS NOT NULL AND r.confidence_raw = 'high' THEN 'high'::text
    WHEN r.path_marketing_addon THEN 'low'::text
    ELSE 'low'::text
  END AS confidence,

  r.hit_inventory,
  r.hit_shipping,
  r.hit_sales_channels,
  r.path_inventory,
  r.path_shipping,
  r.path_sales_channels,
  r.path_marketing_addon

FROM rec r;
