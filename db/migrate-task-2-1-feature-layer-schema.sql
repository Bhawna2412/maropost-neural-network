-- Task 2.1 — Feature layer schema introduction.
-- Ontology: Product → Branch → Module → Feature → Task (Feature node only in this migration).
--
-- Replaces the Phase 1 placeholder `product_features` shape with a first-class Feature record:
--   - Stable key per module (feature_key)
--   - Admin-oriented metadata (name, description, status, source, confidence)
--   - Enforced alignment: product_features.product_id must match product_modules.product_id
--
-- Does not modify product_modules, product_branch_modules, source_artifacts, or artifact_chunks.
-- Does not seed features or create tasks.
--
-- WARNING: Drops legacy `product_features` and clears feature_id pointers on dependent rows
-- (product_tasks, truth_assertions) so the new FK contract can attach cleanly.
-- Coordinate application/repository updates with this DDL in follow-on work.

-- ---------------------------------------------------------------------------
-- 1) Detach dependents: remove legacy references before table replacement
-- ---------------------------------------------------------------------------

alter table product_tasks drop constraint if exists product_tasks_feature_id_fkey;

alter table truth_assertions drop constraint if exists truth_assertions_feature_id_fkey;

update product_tasks set feature_id = null where feature_id is not null;

update truth_assertions set feature_id = null where feature_id is not null;

drop table if exists product_features cascade;

-- ---------------------------------------------------------------------------
-- 2) Core table
-- ---------------------------------------------------------------------------

create table product_features (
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

create index product_features_product_id_idx on product_features (product_id);

create index product_features_module_id_idx on product_features (module_id);

create index product_features_feature_key_idx on product_features (feature_key);

create index product_features_status_idx on product_features (status);

-- ---------------------------------------------------------------------------
-- 3) Trigger: module product must match feature product
-- ---------------------------------------------------------------------------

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

-- ---------------------------------------------------------------------------
-- 4) Reattach foreign keys from existing tables
-- ---------------------------------------------------------------------------

alter table product_tasks
  add constraint product_tasks_feature_id_fkey
  foreign key (feature_id) references product_features (id) on delete set null;

alter table truth_assertions
  add constraint truth_assertions_feature_id_fkey
  foreign key (feature_id) references product_features (id) on delete set null;
