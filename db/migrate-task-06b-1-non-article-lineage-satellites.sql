-- Task 0.6B-1 — Non-article lineage satellites (discussion + api-response).
-- Does not enforce NOT NULL on lineage FKs or add triggers.

create table if not exists discussion_threads (
  id text primary key,
  source_artifact_id text not null unique references source_artifacts(id) on delete cascade,
  product_id text references products(id),
  module_id text references product_modules(id),
  branch_id text,
  title text,
  slug text,
  canonical_url text,
  source_family text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

create table if not exists api_response_artifacts (
  id text primary key,
  source_artifact_id text not null unique references source_artifacts(id) on delete cascade,
  endpoint_id text references api_endpoint_registry(id),
  product_id text references products(id),
  module_id text references product_modules(id),
  branch_id text,
  operation_label text,
  response_status_class text,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table artifact_chunks
  add column if not exists discussion_thread_id text,
  add column if not exists api_response_artifact_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'artifact_chunks_discussion_thread_id_fkey'
  ) then
    alter table artifact_chunks
      add constraint artifact_chunks_discussion_thread_id_fkey
      foreign key (discussion_thread_id) references discussion_threads(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'artifact_chunks_api_response_artifact_id_fkey'
  ) then
    alter table artifact_chunks
      add constraint artifact_chunks_api_response_artifact_id_fkey
      foreign key (api_response_artifact_id) references api_response_artifacts(id) on delete cascade;
  end if;
end $$;

insert into discussion_threads (
  id,
  source_artifact_id,
  product_id,
  module_id,
  branch_id,
  title,
  slug,
  canonical_url,
  source_family
)
select
  'discussion_thread_' || sa.id,
  sa.id,
  sa.product_id,
  sa.module_id,
  sa.branch_id,
  sa.title,
  nullif(sa.raw->>'slug', ''),
  sa.source_url,
  sa.source_family
from source_artifacts sa
where sa.artifact_type = 'discussion'
on conflict (source_artifact_id) do update set
  product_id = excluded.product_id,
  module_id = excluded.module_id,
  branch_id = excluded.branch_id,
  title = excluded.title,
  slug = excluded.slug,
  canonical_url = excluded.canonical_url,
  source_family = excluded.source_family,
  updated_at = now();

insert into api_response_artifacts (
  id,
  source_artifact_id,
  endpoint_id,
  product_id,
  module_id,
  branch_id,
  operation_label,
  response_status_class
)
select
  'api_response_artifact_' || sa.id,
  sa.id,
  null,
  sa.product_id,
  sa.module_id,
  sa.branch_id,
  null,
  null
from source_artifacts sa
where sa.artifact_type = 'api-response'
on conflict (source_artifact_id) do update set
  product_id = excluded.product_id,
  module_id = excluded.module_id,
  branch_id = excluded.branch_id,
  updated_at = now();

update artifact_chunks ac
set discussion_thread_id = dt.id
from discussion_threads dt
where ac.artifact_id = dt.source_artifact_id
  and ac.discussion_thread_id is distinct from dt.id;

update artifact_chunks ac
set api_response_artifact_id = ar.id
from api_response_artifacts ar
where ac.artifact_id = ar.source_artifact_id
  and ac.api_response_artifact_id is distinct from ar.id;

create index if not exists artifact_chunks_discussion_thread_id_idx on artifact_chunks(discussion_thread_id);
create index if not exists artifact_chunks_api_response_artifact_id_idx on artifact_chunks(api_response_artifact_id);
