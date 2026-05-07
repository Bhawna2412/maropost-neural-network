-- Task 1.6 — Article → Module mapping backfill PLAN (read-only; no mutations)
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/plan-task-16-article-module-backfill.sql
--
-- One row per article where articles.module_id IS NULL.

WITH unmapped AS (
  SELECT
    a.id AS article_id,
    a.title AS title,
    a.product_id AS article_product_id,
    a.branch_id AS article_branch_id,
    a.source_artifact_id,
    sa.module_id AS sa_module_id
  FROM articles a
  LEFT JOIN source_artifacts sa ON sa.id = a.source_artifact_id
  WHERE a.module_id IS NULL
),

scoped AS (
  SELECT
    u.*,

    /* All product_modules.id for this article.product_id */
    COALESCE(
      (
        SELECT array_agg(pm.id::text ORDER BY pm.module_key, pm.label)
        FROM product_modules pm
        WHERE pm.product_id IS NOT DISTINCT FROM u.article_product_id
      ),
      array[]::text[]
    ) AS product_candidate_ids,

    /* Modules appearing in product_branch_modules for branches that resolve branch_id + product */
    COALESCE(
      (
        SELECT array_agg(distinct pbm.module_id ORDER BY pbm.module_id::text)
        FROM product_branch_modules pbm
        JOIN product_branches pb ON pb.id = pbm.branch_id
          AND pb.product_id IS NOT DISTINCT FROM u.article_product_id
        WHERE u.article_branch_id IS NOT NULL
          AND (pb.id = u.article_branch_id OR pb.branch_key = u.article_branch_id)
      ),
      array[]::text[]
    ) AS branch_valid_module_ids,

    CASE
      WHEN u.sa_module_id IS NULL THEN false
      WHEN NOT EXISTS (
          SELECT 1
          FROM product_modules pm
          WHERE pm.id = u.sa_module_id
            AND pm.product_id IS NOT DISTINCT FROM u.article_product_id
        ) THEN false
      WHEN u.article_branch_id IS NULL THEN true
      WHEN EXISTS (
          SELECT 1
          FROM product_branch_modules pbm
          JOIN product_branches pb ON pb.id = pbm.branch_id
            AND pb.product_id IS NOT DISTINCT FROM u.article_product_id
          WHERE pbm.module_id = u.sa_module_id
            AND (pb.id = u.article_branch_id OR pb.branch_key = u.article_branch_id)
        ) THEN true
      ELSE false
    END AS sa_module_is_safe

  FROM unmapped u
)

SELECT
  s.article_id::text AS article_id,
  COALESCE(left(s.title, 200), '') AS title,
  s.article_product_id::text AS product_id,
  s.article_branch_id::text AS branch_id,
  s.source_artifact_id::text AS source_artifact_id,

  CASE
    WHEN s.sa_module_id IS NULL THEN '(null)'
    ELSE s.sa_module_id::text
  END AS source_artifact_module_id,

  CASE
    WHEN cardinality(s.product_candidate_ids) = 0 THEN '(none)'
    ELSE array_to_string(s.product_candidate_ids, ', ')
  END AS candidate_product_scope_module_ids,

  CASE
    WHEN s.article_branch_id IS NULL THEN '(no branch — product_branch_modules branch filter skipped)'
    WHEN cardinality(s.branch_valid_module_ids) = 0 THEN '(none for resolved branch)'
    ELSE array_to_string(s.branch_valid_module_ids, ', ')
  END AS candidate_branch_valid_module_ids,

  CASE
    WHEN s.sa_module_is_safe THEN s.sa_module_id::text

    WHEN s.article_branch_id IS NOT NULL
      AND cardinality(s.branch_valid_module_ids) = 1
      THEN s.branch_valid_module_ids[1]::text

    WHEN s.article_branch_id IS NULL
      AND cardinality(s.product_candidate_ids) = 1
      THEN s.product_candidate_ids[1]::text

    ELSE NULL::text
  END AS recommended_module_id,

  CASE
    WHEN s.sa_module_is_safe THEN 'Use source_artifact.module_id — exists under same product_modules row; branch-module link validated when branch_id present.'

    WHEN s.article_branch_id IS NOT NULL AND cardinality(s.branch_valid_module_ids) > 1
      THEN 'No recommendation: multiple branch-valid modules; source_artifact not usable or absent.'

    WHEN s.article_branch_id IS NOT NULL AND cardinality(s.branch_valid_module_ids) = 1
      THEN 'Single branch-valid module via product_branch_modules; source artifact did not yield a usable module.'

    WHEN s.article_branch_id IS NOT NULL AND cardinality(s.branch_valid_module_ids) = 0 AND NOT s.sa_module_is_safe
      THEN 'No recommendation: branch resolves to no junction rows (or unresolved branch).'::text || CASE WHEN s.sa_module_id IS NULL THEN '' ELSE ' source_artifact.module_id rejected (wrong product / missing junction).' END

    WHEN s.article_branch_id IS NULL AND cardinality(s.product_candidate_ids) > 1 AND NOT s.sa_module_is_safe
      THEN 'No recommendation: product has multiple modules without branch — source_artifact not usable or absent.'

    WHEN s.article_branch_id IS NULL AND cardinality(s.product_candidate_ids) = 1 AND NOT s.sa_module_is_safe
      THEN 'Single module under product_id; branch_id absent.'

    WHEN cardinality(s.product_candidate_ids) = 0 AND NOT s.sa_module_is_safe
      THEN 'No recommendation: missing product_id or zero modules seeded for product.'

    ELSE 'No automatic recommendation.'
  END AS recommendation_reason

FROM scoped s

ORDER BY s.article_product_id NULLS LAST, s.article_branch_id NULLS LAST, s.article_id;
