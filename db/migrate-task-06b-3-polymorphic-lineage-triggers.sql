-- Task 0.6B-3 — Conditional polymorphic lineage enforcement on artifact_chunks.
-- Trigger reads source_artifacts.artifact_type. Does not mutate data or SET NOT NULL.

create or replace function artifact_chunks_validate_polymorphic_lineage()
returns trigger
language plpgsql
as $$
declare
  sat_type text;
begin
  select sa.artifact_type into sat_type
  from source_artifacts sa
  where sa.id = new.artifact_id;

  if sat_type is null then
    raise exception
      '[artifact_chunks] artifact_id % not found in source_artifacts',
      new.artifact_id;
  end if;

  if sat_type = 'article' then
    if new.article_id is null or new.section_id is null then
      raise exception
        '[artifact_chunks] article lineage: artifact_id % requires article_id and section_id (chunk %)',
        new.artifact_id,
        new.id;
    end if;
    if new.discussion_thread_id is not null or new.api_response_artifact_id is not null then
      raise exception
        '[artifact_chunks] article lineage: chunk % must not set discussion_thread_id or api_response_artifact_id',
        new.id;
    end if;
    if not exists (
      select 1
      from articles a
      where a.id = new.article_id
        and a.source_artifact_id = new.artifact_id
    ) then
      raise exception
        '[article_chunks] article lineage: chunk % articles row must match source_artifact_id %',
        new.id,
        new.artifact_id;
    end if;
    if not exists (
      select 1
      from article_sections s
      where s.id = new.section_id
        and s.article_id = new.article_id
    ) then
      raise exception
        '[article_chunks] article lineage: chunk % section_id must belong to article_id',
        new.id;
    end if;

  elsif sat_type = 'discussion' then
    if new.discussion_thread_id is null then
      raise exception
        '[artifact_chunks] discussion lineage: artifact_id % requires discussion_thread_id (chunk %)',
        new.artifact_id,
        new.id;
    end if;
    if new.article_id is not null or new.section_id is not null or new.api_response_artifact_id is not null then
      raise exception
        '[artifact_chunks] discussion lineage: chunk % must not set article_id, section_id, or api_response_artifact_id',
        new.id;
    end if;
    if not exists (
      select 1
      from discussion_threads dt
      where dt.id = new.discussion_thread_id
        and dt.source_artifact_id = new.artifact_id
    ) then
      raise exception
        '[article_chunks] discussion lineage: chunk % discussion_threads.source_artifact_id must equal artifact_id %',
        new.id,
        new.artifact_id;
    end if;

  elsif sat_type = 'api-response' then
    if new.api_response_artifact_id is null then
      raise exception
        '[artifact_chunks] api-response lineage: artifact_id % requires api_response_artifact_id (chunk %)',
        new.artifact_id,
        new.id;
    end if;
    if new.article_id is not null or new.section_id is not null or new.discussion_thread_id is not null then
      raise exception
        '[artifact_chunks] api-response lineage: chunk % must not set article_id, section_id, or discussion_thread_id',
        new.id;
    end if;
    if not exists (
      select 1
      from api_response_artifacts ar
      where ar.id = new.api_response_artifact_id
        and ar.source_artifact_id = new.artifact_id
    ) then
      raise exception
        '[article_chunks] api-response lineage: chunk % api_response_artifacts.source_artifact_id must equal artifact_id %',
        new.id,
        new.artifact_id;
    end if;

  end if;

  return new;
end;
$$;

drop trigger if exists artifact_chunks_validate_polymorphic_lineage_bi on artifact_chunks;
drop trigger if exists artifact_chunks_validate_polymorphic_lineage_bu on artifact_chunks;

create trigger artifact_chunks_validate_polymorphic_lineage_bi
  before insert on artifact_chunks
  for each row
  execute procedure artifact_chunks_validate_polymorphic_lineage();

create trigger artifact_chunks_validate_polymorphic_lineage_bu
  before update on artifact_chunks
  for each row
  execute procedure artifact_chunks_validate_polymorphic_lineage();
