-- Polymorphic chunk lineage (discussion / api-response) aligned to current schema.
-- `artifact_chunks` uses article_id/section_id for article-shaped content only.
-- Discussion and API-response chunks must not borrow article/section FKs until
-- satellite tables (e.g. discussion_threads) exist in schema.sql.

-- Detailed rows (expect 0 rows each)
SELECT 'discussion_chunk_has_article_lineage'::text AS check_name, ac.*
FROM artifact_chunks ac
JOIN source_artifacts sa ON sa.id = ac.artifact_id
WHERE sa.artifact_type = 'discussion'
  AND (ac.article_id IS NOT NULL OR ac.section_id IS NOT NULL);

SELECT 'api_response_chunk_has_article_lineage'::text AS check_name, ac.*
FROM artifact_chunks ac
JOIN source_artifacts sa ON sa.id = ac.artifact_id
WHERE sa.artifact_type = 'api-response'
  AND (ac.article_id IS NOT NULL OR ac.section_id IS NOT NULL);

SELECT 'unknown_artifact_type_with_chunks'::text AS check_name, sa.id, sa.artifact_type
FROM source_artifacts sa
WHERE sa.artifact_type NOT IN ('article', 'discussion', 'api-response', 'category', 'knowledge-base')
  AND EXISTS (SELECT 1 FROM artifact_chunks c WHERE c.artifact_id = sa.id);

-- Summary (use violation_count > 0 as failure signal)
SELECT 'discussion_chunk_has_article_lineage' AS check_name,
       count(*)::bigint AS violation_count
FROM artifact_chunks ac
JOIN source_artifacts sa ON sa.id = ac.artifact_id
WHERE sa.artifact_type = 'discussion'
  AND (ac.article_id IS NOT NULL OR ac.section_id IS NOT NULL)

UNION ALL
SELECT 'api_response_chunk_has_article_lineage',
       count(*)::bigint
FROM artifact_chunks ac
JOIN source_artifacts sa ON sa.id = ac.artifact_id
WHERE sa.artifact_type = 'api-response'
  AND (ac.article_id IS NOT NULL OR ac.section_id IS NOT NULL)

UNION ALL
SELECT 'unknown_artifact_type_with_chunks',
       count(*)::bigint
FROM source_artifacts sa
WHERE sa.artifact_type NOT IN ('article', 'discussion', 'api-response', 'category', 'knowledge-base')
  AND EXISTS (SELECT 1 FROM artifact_chunks c WHERE c.artifact_id = sa.id);
