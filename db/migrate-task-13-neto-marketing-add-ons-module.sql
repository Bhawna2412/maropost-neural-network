-- Task 16C — Additive only: Neto "Marketing Add-ons" module + help-articles junction edge
-- Safe to run multiple times (conflict skips only).
--
-- Does NOT update articles, source_artifacts, artifact_chunks, or existing rows beyond these inserts.

insert into product_modules (
  id,
  product_id,
  module_key,
  label,
  description,
  feature_count,
  task_count,
  evidence_count,
  open_signals
)
values (
  'neto-by-maropost-marketing-add-ons',
  'neto-by-maropost',
  'marketing-add-ons',
  'Marketing Add-ons',
  $$Third-party marketing add-ons including reviews, ratings, visual UGC, and storefront marketing integrations (Galaxy help path Add-ons › Marketing). Seed only; taxonomy governance owns scope.$$,
  0,
  0,
  0,
  0
)
on conflict (product_id, module_key) do nothing;

insert into product_branch_modules (id, branch_id, module_id, created_at, updated_at)
select
  'pbm-neto-by-maropost-help-articles-neto-by-maropost-marketing-add-ons'::text,
  pb.id::text,
  pm.id::text,
  now(),
  now()
from product_branches pb
inner join product_modules pm
  on pm.id = 'neto-by-maropost-marketing-add-ons'::text and pm.product_id = pb.product_id
where pb.product_id = 'neto-by-maropost'::text
  and pb.branch_key = 'help-articles'::text
on conflict (branch_id, module_id) do nothing;
