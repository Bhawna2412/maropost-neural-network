-- Phase 0 lineage regression (read-only). Expect violation_count = 0 for every row.
-- Safe to run after ingestion/backfills.

select '1_articles_missing_source_artifact_id' as check_name,
  count(*)::bigint as violation_count
from articles
where source_artifact_id is null

union all

select '2_articles_source_artifact_missing_in_source_table',
  count(*)::bigint
from articles a
left join source_artifacts sa on sa.id = a.source_artifact_id
where sa.id is null

union all

select '3_articles_duplicate_per_source_artifact_id',
  count(*)::bigint
from (
  select source_artifact_id
  from articles
  where source_artifact_id is not null
  group by source_artifact_id
  having count(*) > 1
) duplicates

union all

select '4_article_sections_missing_article_id',
  count(*)::bigint
from article_sections
where article_id is null

union all

select '5_article_sections_orphan_article_id',
  count(*)::bigint
from article_sections s
left join articles a on a.id = s.article_id
where a.id is null

union all

select '6_article_chunks_missing_article_or_section',
  count(*)::bigint
from artifact_chunks ac
join source_artifacts sa on sa.id = ac.artifact_id
where sa.artifact_type = 'article'
  and (ac.article_id is null or ac.section_id is null)

union all

select '7_article_chunks_section_not_belonging_to_article',
  count(*)::bigint
from artifact_chunks ac
join source_artifacts sa on sa.id = ac.artifact_id
left join article_sections s on s.id = ac.section_id
where sa.artifact_type = 'article'
  and ac.section_id is not null
  and (
    ac.article_id is null
    or s.id is null
    or s.article_id is distinct from ac.article_id
  )

union all

select '8_discussion_chunks_missing_discussion_thread_id',
  count(*)::bigint
from artifact_chunks ac
join source_artifacts sa on sa.id = ac.artifact_id
where sa.artifact_type = 'discussion'
  and ac.discussion_thread_id is null

union all

select '9_discussion_chunks_thread_source_mismatch',
  count(*)::bigint
from artifact_chunks ac
join discussion_threads dt on dt.id = ac.discussion_thread_id
where dt.source_artifact_id is distinct from ac.artifact_id

union all

select '10_api_response_chunks_missing_api_response_artifact_id',
  count(*)::bigint
from artifact_chunks ac
join source_artifacts sa on sa.id = ac.artifact_id
where sa.artifact_type = 'api-response'
  and ac.api_response_artifact_id is null

union all

select '11_api_response_chunks_satellite_source_mismatch',
  count(*)::bigint
from artifact_chunks ac
join api_response_artifacts ar on ar.id = ac.api_response_artifact_id
where ar.source_artifact_id is distinct from ac.artifact_id

union all

select '12_wrong_lineage_fks_for_artifact_type',
  count(*)::bigint
from artifact_chunks ac
join source_artifacts sa on sa.id = ac.artifact_id
where
  (
    sa.artifact_type = 'article'
    and (
      ac.discussion_thread_id is not null or ac.api_response_artifact_id is not null
    )
  )
  or (
    sa.artifact_type = 'discussion'
    and (
      ac.article_id is not null
      or ac.section_id is not null
      or ac.api_response_artifact_id is not null
    )
  )
  or (
    sa.artifact_type = 'api-response'
    and (
      ac.article_id is not null
      or ac.section_id is not null
      or ac.discussion_thread_id is not null
    )
  )

order by check_name;
