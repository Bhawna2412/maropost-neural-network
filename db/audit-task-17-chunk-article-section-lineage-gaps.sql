-- Task 17 — Chunk article/section lineage gap analysis (read-only)

--------------------------------------------------------------------------------
-- 1) SUMMARY counts
--------------------------------------------------------------------------------
SELECT
  'summary'::text AS result_set,

  (SELECT COUNT(*)::bigint FROM artifact_chunks) AS total_artifact_chunks,

  (SELECT COUNT(*)::bigint FROM artifact_chunks WHERE article_id IS NULL) AS chunks_article_id_null,

  (SELECT COUNT(*)::bigint FROM artifact_chunks WHERE section_id IS NULL) AS chunks_section_id_null,

  (
    SELECT COUNT(*)::bigint
    FROM artifact_chunks
    WHERE article_id IS NOT NULL AND section_id IS NOT NULL
  ) AS chunks_both_article_and_section_present,

  (
    SELECT COUNT(*)::bigint
    FROM artifact_chunks
    WHERE article_id IS NOT NULL AND section_id IS NULL
  ) AS chunks_article_without_section,

  (
    SELECT COUNT(*)::bigint
    FROM artifact_chunks
    WHERE article_id IS NULL AND section_id IS NOT NULL
  ) AS chunks_section_without_article,

  (
    SELECT COUNT(*)::bigint
    FROM artifact_chunks c
    WHERE c.article_id IS NOT NULL
      AND c.section_id IS NOT NULL
      AND (
        NOT EXISTS (SELECT 1 FROM article_sections s WHERE s.id = c.section_id)
        OR EXISTS (
             SELECT 1 FROM article_sections s
             WHERE s.id = c.section_id AND s.article_id IS DISTINCT FROM c.article_id
           )
      )
  ) AS chunks_article_section_inconsistent,

  (
    SELECT COUNT(*)::bigint
    FROM artifact_chunks c
    WHERE c.article_id IS NULL OR c.section_id IS NULL
       OR (
            c.article_id IS NOT NULL
            AND c.section_id IS NOT NULL
            AND (
              NOT EXISTS (SELECT 1 FROM article_sections s WHERE s.id = c.section_id)
              OR EXISTS (
                   SELECT 1 FROM article_sections s
                   WHERE s.id = c.section_id AND s.article_id IS DISTINCT FROM c.article_id
                 )
            )
          )
  ) AS total_chunks_with_any_lineage_gap;


--------------------------------------------------------------------------------
-- 2) Per-artifact groups for chunks carrying a lineage gap
--------------------------------------------------------------------------------
WITH gap_chunk AS (
  SELECT c.*
  FROM artifact_chunks c
  WHERE c.article_id IS NULL
     OR c.section_id IS NULL
     OR (
          c.article_id IS NOT NULL
          AND c.section_id IS NOT NULL
          AND (
            NOT EXISTS (SELECT 1 FROM article_sections s WHERE s.id = c.section_id)
            OR EXISTS (
                 SELECT 1 FROM article_sections s
                 WHERE s.id = c.section_id AND s.article_id IS DISTINCT FROM c.article_id
               )
          )
        )
),

by_art AS (
  SELECT
    gc.artifact_id,

    COUNT(*)::bigint AS gap_chunk_rows,

    COUNT(*) FILTER (WHERE gc.article_id IS NULL)::bigint AS missing_article_id_count,

    COUNT(*) FILTER (WHERE gc.section_id IS NULL)::bigint AS missing_section_id_count,

    COUNT(*) FILTER (
      WHERE gc.article_id IS NOT NULL
        AND gc.section_id IS NOT NULL
        AND (
          NOT EXISTS (SELECT 1 FROM article_sections sx WHERE sx.id = gc.section_id)
          OR EXISTS (
               SELECT 1 FROM article_sections sx
               WHERE sx.id = gc.section_id AND sx.article_id IS DISTINCT FROM gc.article_id
             )
        )
    )::bigint AS inconsistent_linkage_gap_rows,

    SUM(
      CASE
        WHEN gc.article_id IS NOT NULL AND gc.section_id IS NOT NULL THEN 1 ELSE 0
      END
    )::bigint AS gap_rows_with_some_ids_present
  FROM gap_chunk gc
  GROUP BY gc.artifact_id
),

tot AS (
  SELECT c2.artifact_id, COUNT(*)::bigint AS artifact_total_chunks
  FROM artifact_chunks c2 GROUP BY c2.artifact_id
),

base AS (
  SELECT
    b.artifact_id,
    sas.title AS source_artifact_title,
    sas.artifact_type AS source_artifact_type,
    sas.source_family,
    sas.product_id AS source_product_id,
    sas.branch_id AS source_branch_id,
    sas.module_id AS source_module_pk,
    COALESCE(tot.artifact_total_chunks, 0::bigint) AS artifact_total_chunks,
    b.gap_chunk_rows,
    b.missing_article_id_count,
    b.missing_section_id_count,
    b.inconsistent_linkage_gap_rows,
    (
      SELECT COUNT(*)::bigint FROM articles ar WHERE ar.source_artifact_id = b.artifact_id
    ) AS matched_article_row_count,
    (
      SELECT ar.id::text FROM articles ar WHERE ar.source_artifact_id = b.artifact_id ORDER BY ar.id LIMIT 1
    ) AS mapped_article_id_when_single,
    (
      SELECT COUNT(*)::bigint FROM articles ar JOIN article_sections sx ON sx.article_id = ar.id
      WHERE ar.source_artifact_id = b.artifact_id
    ) AS section_rows_under_article
  FROM by_art b
  INNER JOIN source_artifacts sas ON sas.id = b.artifact_id
  LEFT JOIN tot ON tot.artifact_id = b.artifact_id
),

classified AS (
  SELECT
    bx.*,

    EXISTS (SELECT 1 FROM articles ar WHERE ar.source_artifact_id = bx.artifact_id) AS maps_to_article_via_source_artifact_id,

    (bx.section_rows_under_article > 0) AS article_has_sections,

    CASE
      WHEN bx.inconsistent_linkage_gap_rows > 0 THEN 'invalid_existing_lineage'::text

      WHEN lower(coalesce(bx.source_artifact_type::text, '')) <> lower('article') THEN 'non_article_artifact'::text

      WHEN lower(coalesce(bx.source_artifact_type::text, '')) = lower('article')
           AND bx.matched_article_row_count = 0 THEN 'missing_article_record'::text

      WHEN bx.matched_article_row_count > 1 THEN 'ambiguous'::text

      WHEN bx.section_rows_under_article = 0 THEN 'missing_section_record'::text

      ELSE 'backfillable_article_lineage'::text END AS lineage_gap_classification

  FROM base bx
)


SELECT
  'artifacts'::text AS result_set,

  c.source_artifact_type,
  lineage_gap_classification::text,

  c.artifact_id::text,

  c.source_artifact_title::text,
  c.source_family::text,
  c.source_product_id::text,
  c.source_branch_id::text,
  c.source_module_pk::text,

  c.gap_chunk_rows,
  c.missing_article_id_count,
  c.missing_section_id_count,

  maps_to_article_via_source_artifact_id,
  mapped_article_id_when_single::text,
  matched_article_row_count,
  article_has_sections,

  COALESCE(section_rows_under_article::bigint, 0::bigint)::bigint AS article_section_record_count,

  artifact_total_chunks

FROM classified c
ORDER BY lineage_gap_classification, c.source_artifact_type::text NULLS LAST, c.gap_chunk_rows DESC;


--------------------------------------------------------------------------------
-- 3) Candidate backfill heuristics (article-shaped gaps only)
--------------------------------------------------------------------------------
WITH gap_chunk AS (
  SELECT c.*
  FROM artifact_chunks c
  WHERE c.article_id IS NULL OR c.section_id IS NULL
     OR (
          c.article_id IS NOT NULL AND c.section_id IS NOT NULL
          AND (
            NOT EXISTS (SELECT 1 FROM article_sections s WHERE s.id = c.section_id)
            OR EXISTS (
                 SELECT 1 FROM article_sections s
                 WHERE s.id = c.section_id AND s.article_id IS DISTINCT FROM c.article_id
               )
          )
        )
),

by_art AS (
  SELECT gc.artifact_id, COUNT(*)::bigint AS gap_chunk_rows FROM gap_chunk gc GROUP BY gc.artifact_id
),

base_candidate AS (
  SELECT
    ba.artifact_id,
    ba.gap_chunk_rows,

    sas.artifact_type,
    sas.title,

    (
      SELECT ar.id::text FROM articles ar WHERE ar.source_artifact_id = ba.artifact_id ORDER BY ar.id LIMIT 1
    ) AS article_id_mapped,

    (
      SELECT COUNT(*)::bigint FROM articles ar JOIN article_sections sx ON sx.article_id = ar.id
      WHERE ar.source_artifact_id = ba.artifact_id
    )::bigint AS sect_count,

    (
      EXISTS (
        SELECT 1
        FROM articles ar JOIN article_sections sx ON sx.article_id = ar.id
        WHERE ar.source_artifact_id = ba.artifact_id
          AND (
            coalesce(trim(sx.section_path::text), '') = 'Main Content'
            OR coalesce(trim(lower(sx.heading::text)), '') LIKE '%main%content%'
            OR sx.position = 0
          )
      )
    ) AS has_main_like_section_pattern,

    (
      EXISTS (
        SELECT 1
        FROM artifact_chunks cc
        JOIN articles ar ON ar.source_artifact_id = ba.artifact_id
        JOIN article_sections sx ON sx.article_id = ar.id
        WHERE cc.artifact_id = ba.artifact_id
          AND length(trim(lower(cc.title))) > 6
          AND trim(lower(cc.title)) = trim(lower(sx.heading))
      )
    ) AS has_exact_chunk_title_heading_match,

    (
      CASE
        WHEN lower(coalesce(sas.artifact_type::text,'')) <> 'article'::text THEN 'not_applicable'::text
        WHEN NOT EXISTS (SELECT 1 FROM articles ar WHERE ar.source_artifact_id = ba.artifact_id) THEN 'not_safe'::text
        WHEN EXISTS (
               SELECT 1 FROM artifact_chunks c2
               WHERE c2.artifact_id = ba.artifact_id AND c2.article_id IS NOT NULL AND c2.section_id IS NOT NULL
                 AND (
                   NOT EXISTS (SELECT 1 FROM article_sections sx WHERE sx.id = c2.section_id)
                   OR EXISTS (
                        SELECT 1 FROM article_sections sx
                        WHERE sx.id = c2.section_id AND sx.article_id IS DISTINCT FROM c2.article_id
                      )
                 )
           )
          THEN 'not_safe'::text
        WHEN (SELECT COUNT(*) FROM articles ar WHERE ar.source_artifact_id = ba.artifact_id) <> 1 THEN 'not_safe'::text
        WHEN (SELECT COUNT(*) FROM articles ar JOIN article_sections sx ON sx.article_id = ar.id WHERE ar.source_artifact_id = ba.artifact_id) = 0
          THEN 'needs_default_section_creation'::text

        WHEN (
          EXISTS (
            SELECT 1 FROM articles ar JOIN article_sections sx ON sx.article_id = ar.id
            WHERE ar.source_artifact_id = ba.artifact_id
              AND (coalesce(trim(sx.section_path::text),'') = 'Main Content' OR sx.position = 0
                   OR trim(lower(coalesce(sx.heading::text,''))) LIKE '%main%content%')
          )
          OR (
            EXISTS (
              SELECT 1 FROM articles ar
              WHERE ar.source_artifact_id = ba.artifact_id
            )
            AND (SELECT COUNT(DISTINCT sx.id)::bigint FROM articles ar JOIN article_sections sx ON sx.article_id=ar.id WHERE ar.source_artifact_id = ba.artifact_id) = 1
          )
          )
          THEN 'existing_default_section'::text

        WHEN EXISTS (
               SELECT 1 FROM artifact_chunks cc
               JOIN articles ar ON ar.source_artifact_id = ba.artifact_id
               JOIN article_sections sx ON sx.article_id = ar.id AND trim(lower(cc.title)) = trim(lower(sx.heading))
               WHERE cc.artifact_id = ba.artifact_id AND length(trim(cc.title)) > 6)
          THEN 'exact_heading_match_possible'::text

        WHEN (SELECT COUNT(DISTINCT sx.id)::bigint FROM articles ar JOIN article_sections sx ON sx.article_id=ar.id WHERE ar.source_artifact_id = ba.artifact_id) >= 2
          THEN 'not_safe'::text

        ELSE 'needs_default_section_creation'::text END
    ) AS safest_section_strategy
  FROM by_art ba INNER JOIN source_artifacts sas ON sas.id = ba.artifact_id

  WHERE EXISTS (SELECT 1 FROM gap_chunk g WHERE g.artifact_id = ba.artifact_id)
),

final_candidate AS (
  SELECT bc.*,

    CASE
      WHEN bc.safest_section_strategy IN ('existing_default_section'::text,'exact_heading_match_possible'::text,'needs_default_section_creation'::text)
        THEN bc.gap_chunk_rows
      ELSE 0::bigint
    END AS estimated_chunks_backfillable_strategy_scope
  FROM base_candidate bc

  WHERE lower(coalesce(bc.artifact_type::text, '')) = 'article'::text
    AND bc.safest_section_strategy IN (
      'existing_default_section'::text,
      'exact_heading_match_possible'::text,
      'needs_default_section_creation'::text
    )
)

SELECT
  'candidates'::text AS result_set,

  fc.artifact_id::text,

  fc.article_id_mapped::text AS article_id,

  fc.safest_section_strategy,

  fc.estimated_chunks_backfillable_strategy_scope::bigint,

  fc.artifact_type::text,
  fc.title::text AS source_artifact_title,

  fc.sect_count::bigint AS mapped_article_section_count,

  fc.has_exact_chunk_title_heading_match,
  fc.has_main_like_section_pattern

FROM final_candidate fc
ORDER BY fc.estimated_chunks_backfillable_strategy_scope DESC NULLS LAST, fc.artifact_id;
