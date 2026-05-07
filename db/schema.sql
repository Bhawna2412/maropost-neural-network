-- Maropost Neural Network phase 1 foundation schema.
-- This file captures the first stable storage contract for the knowledge substrate.

create table if not exists products (
  id text primary key,
  label text not null,
  galaxy_hub_url text not null,
  description text not null,
  status text not null check (status in ('seeded', 'configured', 'needs-review')),
  shell_type text not null default 'core' check (shell_type in ('core', 'legacy', 'pipeline', 'draft')),
  visibility_status text not null default 'active' check (visibility_status in ('active', 'hidden', 'admin-only')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table products add column if not exists shell_type text not null default 'core';
alter table products add column if not exists visibility_status text not null default 'active';
alter table products drop constraint if exists products_shell_type_check;
alter table products add constraint products_shell_type_check check (shell_type in ('core', 'legacy', 'pipeline', 'draft'));
alter table products drop constraint if exists products_visibility_status_check;
alter table products add constraint products_visibility_status_check check (visibility_status in ('active', 'hidden', 'admin-only'));

create table if not exists product_branches (
  id text primary key,
  product_id text not null references products(id),
  branch_key text not null,
  label text not null,
  source_family text not null,
  evidence_tier text not null,
  purpose text not null,
  hub_url_pattern text not null,
  configured boolean not null default false,
  health text not null default 'not-configured',
  unique (product_id, branch_key)
);

create table if not exists product_modules (
  id text primary key,
  product_id text not null references products(id),
  module_key text not null,
  label text not null,
  description text not null,
  feature_count integer not null default 0,
  task_count integer not null default 0,
  evidence_count integer not null default 0,
  open_signals integer not null default 0,
  unique (product_id, module_key)
);

create table if not exists product_branch_modules (
  id text primary key,
  branch_id text not null references product_branches(id) on delete cascade,
  module_id text not null references product_modules(id) on delete cascade,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (branch_id, module_id)
);

create index if not exists product_branch_modules_branch_id_idx on product_branch_modules(branch_id);
create index if not exists product_branch_modules_module_id_idx on product_branch_modules(module_id);

create or replace function product_branch_modules_same_product_chk()
returns trigger
language plpgsql
as $$
declare
  branch_product text;
  module_product text;
begin
  select product_id into strict branch_product
  from product_branches
  where id = new.branch_id;

  select product_id into strict module_product
  from product_modules
  where id = new.module_id;

  if branch_product is distinct from module_product then
    raise exception
      '[product_branch_modules] branch_id % (product %) and module_id % (product %) must belong to the same product',
      new.branch_id,
      branch_product,
      new.module_id,
      module_product;
  end if;

  return new;
end;
$$;

drop trigger if exists product_branch_modules_same_product_bi on product_branch_modules;
drop trigger if exists product_branch_modules_same_product_bu on product_branch_modules;

create trigger product_branch_modules_same_product_bi
  before insert on product_branch_modules
  for each row
  execute procedure product_branch_modules_same_product_chk();

create trigger product_branch_modules_same_product_bu
  before update on product_branch_modules
  for each row
  execute procedure product_branch_modules_same_product_chk();

create table if not exists product_features (
  id text primary key,
  product_id text not null references products (id) on delete cascade,
  module_id text not null references product_modules (id) on delete cascade,
  feature_key text not null,
  name text not null,
  description text,
  status text not null default 'active',
  source text not null default 'admin',
  confidence numeric(5, 4) not null default 1.0000,
  created_at timestamptz default now(),
  updated_at timestamptz default now(),
  unique (module_id, feature_key)
);

create or replace function product_features_validate_module_product()
returns trigger
language plpgsql
as $$
declare
  module_product_id text;
begin
  select pm.product_id into strict module_product_id
  from product_modules pm
  where pm.id = new.module_id;

  if new.product_id is distinct from module_product_id then
    raise exception
      '[product_features] product_id % does not match product_modules.product_id % for module_id %',
      new.product_id,
      module_product_id,
      new.module_id;
  end if;

  return new;
end;
$$;

drop trigger if exists product_features_validate_module_product_bi on product_features;
drop trigger if exists product_features_validate_module_product_bu on product_features;

create trigger product_features_validate_module_product_bi
  before insert on product_features
  for each row
  execute procedure product_features_validate_module_product();

create trigger product_features_validate_module_product_bu
  before update on product_features
  for each row
  execute procedure product_features_validate_module_product();

create table if not exists product_tasks (
  id text primary key,
  feature_id text references product_features(id) on delete set null,
  product_id text not null references products(id),
  module_id text references product_modules(id),
  label text not null,
  role text,
  status text not null default 'candidate' check (status in ('candidate', 'verified', 'rejected')),
  confidence numeric(5, 4) not null default 0.5,
  source_count integer not null default 0,
  evidence jsonb not null default '[]'::jsonb,
  ontology_spine jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (product_id, module_id, feature_id, label)
);

alter table product_modules add column if not exists feature_count integer not null default 0;
alter table product_modules add column if not exists task_count integer not null default 0;
alter table product_modules add column if not exists evidence_count integer not null default 0;
alter table product_modules add column if not exists open_signals integer not null default 0;

create table if not exists knowledge_nodes (
  id text primary key,
  node_type text not null,
  label text not null,
  product_id text references products(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists relationship_records (
  id text primary key,
  from_node_id text not null references knowledge_nodes(id),
  to_node_id text not null references knowledge_nodes(id),
  relationship_type text not null,
  source text not null,
  confidence numeric(5, 4) not null check (confidence >= 0 and confidence <= 1),
  created_at timestamptz not null default now(),
  last_verified_at timestamptz
);

create table if not exists api_endpoint_registry (
  id text primary key,
  method text not null,
  path text not null,
  endpoint_group text not null,
  purpose text not null,
  auth_type text not null,
  owner text not null,
  last_verified_at timestamptz,
  unique (method, path)
);

create table if not exists managed_config_records (
  id text primary key,
  area text not null,
  label text not null,
  state text not null check (state in ('draft', 'published', 'archived')),
  version integer not null default 1,
  config jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by text not null
);

create table if not exists evidence_records (
  id text primary key,
  evidence_type text not null,
  source_family text not null,
  evidence_tier text not null,
  product_id text references products(id),
  module_id text references product_modules(id),
  source_url text,
  title text not null,
  summary text not null,
  freshness text not null default 'unknown',
  confidence numeric(5, 4) not null default 0.5,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists uat_evidence_records (
  id text primary key references evidence_records(id),
  feature text not null,
  task text not null,
  user_role text not null,
  ui_path text not null,
  environment text not null,
  build_version text not null,
  observed_behavior text not null,
  expected_behavior text not null,
  result text not null check (result in ('pass', 'fail', 'blocked', 'changed', 'unknown')),
  review_status text not null check (review_status in ('unreviewed', 'reviewed', 'disputed', 'superseded')),
  captured_at timestamptz not null
);

create table if not exists uat_target_configs (
  id text primary key,
  product_id text not null references products(id),
  module_id text references product_modules(id),
  label text not null,
  base_url text not null,
  environment text not null check (environment in ('uat', 'staging', 'demo', 'production-observation')),
  auth_strategy text not null check (auth_strategy in ('manual-session', 'credential-ref', 'sso', 'public', 'unknown')),
  credential_ref text,
  crawl_scope jsonb not null default '{}'::jsonb,
  status text not null default 'draft' check (status in ('draft', 'active', 'paused', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists uat_journeys (
  id text primary key,
  target_id text not null references uat_target_configs(id) on delete cascade,
  product_id text not null references products(id),
  module_id text references product_modules(id),
  feature text not null,
  task text not null,
  user_role text not null,
  start_url text not null,
  ui_path text not null,
  expected_outcome text not null,
  crawl_depth integer not null default 2,
  status text not null default 'draft' check (status in ('draft', 'ready', 'paused', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists uat_runs (
  id text primary key,
  target_id text not null references uat_target_configs(id),
  journey_id text references uat_journeys(id) on delete set null,
  status text not null check (status in ('queued', 'running', 'success', 'warning', 'failed', 'blocked')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  pages_visited integer not null default 0,
  observations_created integer not null default 0,
  error text,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists knowledge_quality_signals (
  id text primary key,
  product_id text not null references products(id),
  module_id text references product_modules(id),
  signal_type text not null,
  label text not null,
  severity text not null check (severity in ('low', 'medium', 'high')),
  source_count integer not null default 0,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists truth_assertions (
  id text primary key,
  product_id text not null references products(id),
  module_id text references product_modules(id),
  feature_id text references product_features(id) on delete set null,
  task_id text references product_tasks(id) on delete set null,
  claim text not null,
  status text not null check (status in ('supported', 'weak', 'stale', 'conflicted', 'needs-review')),
  confidence numeric(5, 4) not null check (confidence >= 0 and confidence <= 1),
  evidence_count integer not null default 0,
  source_families text[] not null default array[]::text[],
  branch_ids text[] not null default array[]::text[],
  ontology_spine jsonb not null default '{}'::jsonb,
  metadata jsonb not null default '{}'::jsonb,
  generated_by text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists truth_conflicts (
  id text primary key,
  product_id text not null references products(id),
  module_id text references product_modules(id),
  truth_assertion_id text references truth_assertions(id) on delete cascade,
  conflict_type text not null check (conflict_type in ('stale-content', 'weak-evidence', 'mapping-review', 'source-disagreement')),
  severity text not null check (severity in ('low', 'medium', 'high')),
  label text not null,
  evidence_count integer not null default 0,
  source_signal_ids text[] not null default array[]::text[],
  status text not null default 'open' check (status in ('open', 'acknowledged', 'resolved', 'dismissed')),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists connector_configs (
  id text primary key,
  source_family text not null,
  label text not null,
  base_url text not null,
  auth_type text not null,
  state text not null check (state in ('draft', 'enabled', 'paused', 'failed')),
  enabled boolean not null default false,
  product_ids text[] not null default array[]::text[],
  schedule text not null,
  last_run_at timestamptz,
  last_status text not null default 'never-run' check (last_status in ('never-run', 'success', 'warning', 'failed')),
  updated_at timestamptz not null default now()
);

create table if not exists ingestion_runs (
  id text primary key,
  connector_id text not null references connector_configs(id),
  status text not null check (status in ('queued', 'processing', 'running', 'success', 'warning', 'failed')),
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  discovered_count integer not null default 0,
  stored_count integer not null default 0,
  error text
);

-- Widen the status constraint to include async-queue states on existing databases
alter table ingestion_runs drop constraint if exists ingestion_runs_status_check;
alter table ingestion_runs add constraint ingestion_runs_status_check
  check (status in ('queued', 'processing', 'running', 'success', 'warning', 'failed'));

create table if not exists source_artifacts (
  id text primary key,
  connector_id text not null references connector_configs(id),
  source_family text not null,
  product_id text references products(id),
  module_id text references product_modules(id),
  branch_id text,
  mapping_scope text not null default 'review' check (mapping_scope in ('product', 'global', 'ignored', 'review')),
  mapping_status text not null default 'unmapped' check (mapping_status in ('unmapped', 'mapped', 'needs-review', 'ignored')),
  mapping_confidence numeric(5, 4) check (mapping_confidence is null or (mapping_confidence >= 0 and mapping_confidence <= 1)),
  mapping_rationale text,
  ontology_path jsonb not null default '[]'::jsonb,
  source_url text not null,
  title text not null,
  artifact_type text not null,
  raw jsonb not null default '{}'::jsonb,
  content_hash text not null default '',
  artifact_version integer not null default 1,
  content_changed_at timestamptz,
  ontology_spine jsonb not null default '{}'::jsonb,
  discovered_at timestamptz not null default now(),
  last_fetched_at timestamptz not null default now(),
  unique (connector_id, source_url)
);

create table if not exists articles (
  id text primary key,
  source_artifact_id text not null unique references source_artifacts(id) on delete cascade,
  product_id text,
  branch_id text,
  module_id text,
  title text,
  slug text,
  canonical_url text,
  source_family text,
  last_source_updated_at timestamptz,
  created_at timestamptz default now(),
  updated_at timestamptz default now()
);

alter table articles drop constraint if exists articles_product_id_fkey;
alter table articles drop constraint if exists articles_branch_id_fkey;
alter table articles drop constraint if exists articles_module_id_fkey;

create table if not exists article_sections (
  id text primary key,
  article_id text not null references articles(id) on delete cascade,
  parent_section_id text references article_sections(id) on delete cascade,
  heading text,
  section_path text,
  level integer,
  position integer,
  created_at timestamptz default now()
);

create table if not exists source_artifact_versions (
  id text primary key,
  artifact_id text not null references source_artifacts(id) on delete cascade,
  content_hash text not null,
  artifact_version integer not null,
  title text not null,
  artifact_type text not null,
  source_url text not null,
  raw jsonb not null default '{}'::jsonb,
  ontology_spine jsonb not null default '{}'::jsonb,
  captured_at timestamptz not null default now(),
  unique (artifact_id, content_hash)
);

create table if not exists source_artifact_review_events (
  id text primary key,
  artifact_id text not null references source_artifacts(id) on delete cascade,
  previous_mapping_status text,
  new_mapping_status text not null,
  previous_mapping_scope text,
  new_mapping_scope text not null,
  previous_product_id text,
  new_product_id text,
  previous_module_id text,
  new_module_id text,
  previous_branch_id text,
  new_branch_id text,
  previous_mapping_confidence numeric(5, 4),
  new_mapping_confidence numeric(5, 4),
  rationale text not null,
  reviewed_by text not null,
  review_note text,
  created_at timestamptz not null default now()
);

create table if not exists artifact_chunks (
  id text primary key,
  artifact_id text not null references source_artifacts(id) on delete cascade,
  product_id text references products(id),
  module_id text references product_modules(id),
  branch_id text,
  article_id text references articles(id) on delete cascade,
  section_id text references article_sections(id) on delete cascade,
  chunk_index integer not null,
  title text not null,
  content text not null,
  token_estimate integer not null default 0,
  evidence_id text not null references evidence_records(id),
  source_url text not null,
  ontology_path jsonb not null default '[]'::jsonb,
  ontology_spine jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (artifact_id, chunk_index)
);

create table if not exists chunk_semantics (
  id text primary key,
  chunk_id text not null references artifact_chunks(id) on delete cascade,
  artifact_id text not null references source_artifacts(id) on delete cascade,
  product_id text references products(id),
  module_id text references product_modules(id),
  branch_id text,
  intents text[] not null default array[]::text[],
  topics text[] not null default array[]::text[],
  entities jsonb not null default '[]'::jsonb,
  roles text[] not null default array[]::text[],
  feature_candidates text[] not null default array[]::text[],
  task_candidates text[] not null default array[]::text[],
  confidence numeric(5, 4) not null default 0.5,
  processor_version text not null,
  ontology_spine jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chunk_id, processor_version)
);

create table if not exists chunk_embeddings (
  id text primary key,
  chunk_id text not null references artifact_chunks(id) on delete cascade,
  artifact_id text not null references source_artifacts(id) on delete cascade,
  product_id text references products(id),
  module_id text references product_modules(id),
  branch_id text,
  provider text not null,
  model text not null,
  dimensions integer not null,
  embedding jsonb not null,
  content_hash text not null,
  ontology_spine jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (chunk_id, provider, model)
);

alter table source_artifacts add column if not exists module_id text references product_modules(id);
alter table source_artifacts add column if not exists branch_id text;
alter table source_artifacts add column if not exists mapping_scope text not null default 'review';
alter table source_artifacts add column if not exists mapping_status text not null default 'unmapped';
alter table source_artifacts add column if not exists mapping_confidence numeric(5, 4);
alter table source_artifacts add column if not exists mapping_rationale text;
alter table source_artifacts add column if not exists ontology_path jsonb not null default '[]'::jsonb;
alter table source_artifacts add column if not exists content_hash text not null default '';
alter table source_artifacts add column if not exists artifact_version integer not null default 1;
alter table source_artifacts add column if not exists content_changed_at timestamptz;
alter table source_artifacts add column if not exists ontology_spine jsonb not null default '{}'::jsonb;
alter table source_artifact_versions add column if not exists ontology_spine jsonb not null default '{}'::jsonb;
alter table artifact_chunks add column if not exists ontology_spine jsonb not null default '{}'::jsonb;

alter table artifact_chunks
  add column if not exists article_id text,
  add column if not exists section_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'artifact_chunks_article_id_fkey'
  ) then
    alter table artifact_chunks
      add constraint artifact_chunks_article_id_fkey
      foreign key (article_id) references articles(id) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint where conname = 'artifact_chunks_section_id_fkey'
  ) then
    alter table artifact_chunks
      add constraint artifact_chunks_section_id_fkey
      foreign key (section_id) references article_sections(id) on delete cascade;
  end if;
end $$;

create index if not exists artifact_chunks_artifact_idx on artifact_chunks(artifact_id);
create index if not exists artifact_chunks_product_idx on artifact_chunks(product_id);
create index if not exists artifact_chunks_branch_idx on artifact_chunks(branch_id);
create index if not exists artifact_chunks_article_id_idx on artifact_chunks(article_id);
create index if not exists artifact_chunks_section_id_idx on artifact_chunks(section_id);
create index if not exists relationship_records_from_idx on relationship_records(from_node_id);
create index if not exists relationship_records_to_idx on relationship_records(to_node_id);
drop index if exists product_features_product_idx;
drop index if exists product_features_module_idx;

create index if not exists product_features_product_id_idx on product_features (product_id);
create index if not exists product_features_module_id_idx on product_features (module_id);
create index if not exists product_features_feature_key_idx on product_features (feature_key);
create index if not exists product_features_status_idx on product_features (status);
create index if not exists product_tasks_product_idx on product_tasks(product_id);
create index if not exists product_tasks_module_idx on product_tasks(module_id);
create index if not exists product_tasks_feature_idx on product_tasks(feature_id);
create index if not exists evidence_records_product_idx on evidence_records(product_id);
create index if not exists evidence_records_source_family_idx on evidence_records(source_family);
create index if not exists uat_targets_product_idx on uat_target_configs(product_id);
create index if not exists uat_journeys_product_idx on uat_journeys(product_id);
create index if not exists uat_runs_target_idx on uat_runs(target_id);
create index if not exists quality_signals_product_idx on knowledge_quality_signals(product_id);
create index if not exists quality_signals_type_idx on knowledge_quality_signals(signal_type);
create index if not exists truth_assertions_product_idx on truth_assertions(product_id);
create index if not exists truth_assertions_module_idx on truth_assertions(module_id);
create index if not exists truth_assertions_status_idx on truth_assertions(status);
create index if not exists truth_conflicts_product_idx on truth_conflicts(product_id);
create index if not exists truth_conflicts_status_idx on truth_conflicts(status);
create index if not exists source_artifacts_product_idx on source_artifacts(product_id);
create index if not exists source_artifacts_mapping_idx on source_artifacts(mapping_status);
create index if not exists source_artifacts_connector_idx on source_artifacts(connector_id);
create index if not exists source_artifacts_content_hash_idx on source_artifacts(content_hash);
create index if not exists articles_product_idx on articles(product_id);
create index if not exists articles_branch_idx on articles(branch_id);
create index if not exists articles_module_idx on articles(module_id);
create index if not exists article_sections_article_idx on article_sections(article_id);
create index if not exists article_sections_parent_idx on article_sections(parent_section_id);
create index if not exists source_artifact_versions_artifact_idx on source_artifact_versions(artifact_id);
create index if not exists source_artifact_versions_hash_idx on source_artifact_versions(content_hash);
create index if not exists source_artifact_review_events_artifact_idx on source_artifact_review_events(artifact_id);
create index if not exists source_artifact_review_events_created_idx on source_artifact_review_events(created_at);
create index if not exists chunk_semantics_chunk_idx on chunk_semantics(chunk_id);
create index if not exists chunk_semantics_product_idx on chunk_semantics(product_id);
create index if not exists chunk_semantics_branch_idx on chunk_semantics(branch_id);
create index if not exists chunk_semantics_topics_idx on chunk_semantics using gin(topics);
create index if not exists chunk_semantics_intents_idx on chunk_semantics using gin(intents);
create index if not exists chunk_embeddings_chunk_idx on chunk_embeddings(chunk_id);
create index if not exists chunk_embeddings_product_idx on chunk_embeddings(product_id);
create index if not exists chunk_embeddings_branch_idx on chunk_embeddings(branch_id);
create index if not exists chunk_embeddings_provider_idx on chunk_embeddings(provider, model);
create index if not exists ingestion_runs_connector_idx on ingestion_runs(connector_id);
