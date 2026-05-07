-- Article / section / chunk lineage sanity checks (expect zero rows unless noted).

SELECT *
FROM articles
WHERE source_artifact_id IS NULL;

SELECT a.*
FROM articles a
LEFT JOIN source_artifacts sa ON sa.id = a.source_artifact_id
WHERE sa.id IS NULL;

SELECT ac.*
FROM artifact_chunks ac
JOIN source_artifacts sa ON sa.id = ac.artifact_id
WHERE sa.artifact_type = 'article'
  AND ac.article_id IS NULL;

SELECT ac.*
FROM artifact_chunks ac
JOIN source_artifacts sa ON sa.id = ac.artifact_id
WHERE sa.artifact_type = 'article'
  AND ac.section_id IS NULL;

SELECT ac.*
FROM artifact_chunks ac
JOIN article_sections s ON s.id = ac.section_id
WHERE ac.article_id IS NOT NULL
  AND ac.section_id IS NOT NULL
  AND s.article_id <> ac.article_id;

SELECT a.*
FROM articles a
LEFT JOIN article_sections s
  ON s.article_id = a.id
  AND s.heading = 'Main Content'
  AND s.section_path = 'Main Content'
  AND s.level = 1
  AND s.position = 0
WHERE s.id IS NULL;

SELECT
  article_id,
  COUNT(*) AS main_content_section_count
FROM article_sections
WHERE heading = 'Main Content'
  AND section_path = 'Main Content'
  AND level = 1
  AND position = 0
GROUP BY article_id
HAVING COUNT(*) > 1;

SELECT sa.*
FROM source_artifacts sa
LEFT JOIN articles a ON a.source_artifact_id = sa.id
WHERE sa.artifact_type = 'article'
  AND a.id IS NULL;
