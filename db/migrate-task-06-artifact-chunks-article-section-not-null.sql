-- Task 0.6 — Controlled NOT NULL on artifact_chunks.article_id / section_id
-- No data modification. Run pre-checks; expect 0 for each before applying the DO block.

-- Pre-check 1: rows missing article_id
select count(*) as artifact_chunks_article_id_null_count
from artifact_chunks
where article_id is null;

-- Pre-check 2: rows missing section_id
select count(*) as artifact_chunks_section_id_null_count
from artifact_chunks
where section_id is null;

-- Optional detail (expect no rows before enforcement):
-- select id, artifact_id from artifact_chunks where article_id is null;
-- select id, artifact_id from artifact_chunks where section_id is null;

do $$
declare
  null_article bigint;
  null_section bigint;
begin
  select count(*) into null_article
  from artifact_chunks
  where article_id is null;

  select count(*) into null_section
  from artifact_chunks
  where section_id is null;

  if null_article > 0 or null_section > 0 then
    raise exception
      'migrate-task-0.6 blocked: artifact_chunks has % rows with article_id null, % rows with section_id null (fix data before SET NOT NULL)',
      null_article,
      null_section;
  end if;

  alter table artifact_chunks
    alter column article_id set not null,
    alter column section_id set not null;
end $$;
