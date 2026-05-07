-- Task 1.8 — Optional read-only view: chunk lineage classification (ontology policy).
--
-- Policy (see README.md "Non-Article Chunk Lineage Policy"):
--   - article_lineage:    source artifact is article AND chunk has article_id + section_id
--   - non_article_lineage: source artifact is not article (discussion, api-response, future types)
--   - invalid:           article artifact missing article_id or section_id
--
-- Applies only CREATE OR REPLACE VIEW — no table mutation. Run manually:
--   psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/view-chunk-lineage-classification.sql
--
-- Classification counts:
--   SELECT lineage_type, COUNT(*) FROM chunk_lineage_classification GROUP BY 1 ORDER BY 2 DESC;

CREATE OR REPLACE VIEW chunk_lineage_classification AS
SELECT
  c.id AS chunk_id,
  c.artifact_id,
  sa.artifact_type::text AS artifact_type,
  c.product_id,
  c.branch_id,
  c.module_id,
  c.article_id,
  c.section_id,
  CASE
    WHEN sa.artifact_type = 'article'
         AND c.article_id IS NOT NULL
         AND c.section_id IS NOT NULL THEN
      'article_lineage'::text
    WHEN sa.artifact_type IS DISTINCT FROM 'article' THEN
      'non_article_lineage'::text
    ELSE
      'invalid'::text
  END AS lineage_type
FROM artifact_chunks c
JOIN source_artifacts sa ON sa.id = c.artifact_id;
